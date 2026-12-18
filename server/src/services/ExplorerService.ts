import fs from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../db/index.js';
import type { AuthenticatedProfile } from './AuthService.js';
import { AuthService } from './AuthService.js';
import { ThumbnailService } from './ThumbnailService.js';
import {
  getBaseName,
  getParentPath,
  isSupportedVideo,
  naturalSort,
  normalizeMediaPath,
  shouldIgnoreEntry,
} from '../utils/pathUtils.js';
import { ERROR_MESSAGES, MEDIA_ITEM_TYPE, type MediaItemType } from '../constants.js';

export interface ExplorerItem {
  name: string;
  path: string;
  type: 'folder' | 'video';
  sizeBytes?: number;
  modifiedAt?: string;
  isPinned?: boolean;
  thumbnailUrl?: string | null;
  progress?: {
    positionSeconds: number;
    durationSeconds: number;
    audioTrackIndex: number | null;
    subtitleTrackIndex: number | null;
    updatedAt: string;
  } | null;
}

export interface TreeNode {
  name: string;
  path: string;
  children: TreeNode[];
}

export interface PinnedFolder {
  id: number;
  folderPath: string;
  displayName: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

export interface BookmarkVideoItem {
  videoPath: string;
  title: string;
  folderPath: string;
  folderName: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

export interface BookmarkCollection {
  title: string;
  items: BookmarkVideoItem[];
}

export interface RecentVideoItem {
  path: string;
  title: string;
  folderPath: string;
  folderName: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

interface ThumbnailRow {
  target_path: string;
  thumbnail_url: string;
}

interface ProgressRow {
  video_path: string;
  position_seconds: number;
  duration_seconds: number;
  audio_track_index: number | null;
  subtitle_track_index: number | null;
  updated_at: Date;
}

interface PinRow {
  id: string;
  folder_path: string;
  display_name: string | null;
  created_at: Date;
}

export class ExplorerService {
  static async getThumbnailMap(_profileId?: string): Promise<Map<string, string>> {
    const res = await pool.query<ThumbnailRow>(
      'SELECT target_path, thumbnail_url FROM media_thumbnails'
    );
    const map = new Map<string, string>();
    for (const row of res.rows) {
      map.set(normalizeMediaPath(row.target_path), row.thumbnail_url);
    }
    return map;
  }

  static resolveThumbnailUrl(
    targetPath: string,
    _type: MediaItemType,
    thumbMap: Map<string, string>
  ): string | null {
    const normalized = normalizeMediaPath(targetPath);
    const exact = thumbMap.get(normalized);
    if (exact) return exact;

    // Check ancestor folders
    let current = path.posix.dirname(normalized);
    while (current && current !== '/' && current !== '.') {
      const ancestorThumb = thumbMap.get(current);
      if (ancestorThumb) return ancestorThumb;
      const parent = path.posix.dirname(current);
      if (parent === current) break;
      current = parent;
    }

    return null;
  }

  static async listDirectory(
    profile: AuthenticatedProfile,
    requestedPath?: string
  ): Promise<{ currentPath: string | null; items: ExplorerItem[] }> {
    const [thumbMap, pinsRes] = await Promise.all([
      ExplorerService.getThumbnailMap(profile.id),
      pool.query<{ folder_path: string }>(
        'SELECT folder_path FROM pinned_folders WHERE profile_id = $1',
        [profile.id]
      ),
    ]);
    const pinnedSet = new Set(pinsRes.rows.map((r) => normalizeMediaPath(r.folder_path)));

    // Root listing: return profile's allowedPaths
    if (!requestedPath || !requestedPath.trim()) {
      const items: ExplorerItem[] = [];
      for (const rootPath of profile.allowedPaths) {
        const normalized = normalizeMediaPath(rootPath);
        try {
          const stat = await fs.stat(normalized);
          if (stat.isDirectory()) {
            items.push({
              name: getBaseName(normalized) || normalized,
              path: normalized,
              type: MEDIA_ITEM_TYPE.FOLDER,
              isPinned: pinnedSet.has(normalized),
              thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, MEDIA_ITEM_TYPE.FOLDER, thumbMap),
            });
          }
        } catch {
          // Skip non-existent root paths gracefully
        }
      }
      return { currentPath: null, items };
    }

    const normalized = normalizeMediaPath(requestedPath);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }

    const entries = await fs.readdir(normalized, { withFileTypes: true });
    const folders: ExplorerItem[] = [];
    const videos: ExplorerItem[] = [];
    const videoPaths: string[] = [];

    for (const entry of entries) {
      if (shouldIgnoreEntry(entry.name)) continue;
      const fullPath = path.posix.join(normalized, entry.name);

      if (entry.isDirectory()) {
        folders.push({
          name: entry.name,
          path: fullPath,
          type: MEDIA_ITEM_TYPE.FOLDER,
          isPinned: pinnedSet.has(fullPath),
          thumbnailUrl: ExplorerService.resolveThumbnailUrl(fullPath, MEDIA_ITEM_TYPE.FOLDER, thumbMap),
        });
      } else if (entry.isFile() && isSupportedVideo(entry.name)) {
        let sizeBytes: number | undefined;
        let modifiedAt: string | undefined;
        try {
          const stat = await fs.stat(fullPath);
          sizeBytes = stat.size;
          modifiedAt = stat.mtime.toISOString();
        } catch {
          // ignore stat failure
        }
        videoPaths.push(fullPath);
        videos.push({
          name: entry.name,
          path: fullPath,
          type: MEDIA_ITEM_TYPE.VIDEO,
          sizeBytes,
          modifiedAt,
          thumbnailUrl: ExplorerService.resolveThumbnailUrl(fullPath, MEDIA_ITEM_TYPE.VIDEO, thumbMap),
          progress: null,
        });
      }
    }

    if (videoPaths.length > 0) {
      const progressRes = await pool.query<ProgressRow>(
        `SELECT video_path, position_seconds, duration_seconds, audio_track_index, subtitle_track_index, updated_at
         FROM playback_progress
         WHERE profile_id = $1 AND video_path = ANY($2::text[])`,
        [profile.id, videoPaths]
      );
      const progressMap = new Map<string, ExplorerItem['progress']>();
      for (const row of progressRes.rows) {
        progressMap.set(row.video_path, {
          positionSeconds: row.position_seconds,
          durationSeconds: row.duration_seconds,
          audioTrackIndex: row.audio_track_index,
          subtitleTrackIndex: row.subtitle_track_index,
          updatedAt: row.updated_at.toISOString(),
        });
      }
      for (const video of videos) {
        video.progress = progressMap.get(video.path) ?? null;
      }
    }

    folders.sort((a, b) => naturalSort(a.name, b.name));
    videos.sort((a, b) => naturalSort(a.name, b.name));

    return {
      currentPath: normalized,
      items: [...folders, ...videos],
    };
  }

  static async getTree(
    profile: AuthenticatedProfile,
    requestedPath?: string,
    maxDepth = 2
  ): Promise<TreeNode[]> {
    const buildNode = async (dirPath: string, depth: number): Promise<TreeNode | null> => {
      try {
        const stat = await fs.stat(dirPath);
        if (!stat.isDirectory()) return null;
      } catch {
        return null;
      }

      const children: TreeNode[] = [];
      if (depth < maxDepth) {
        try {
          const entries = await fs.readdir(dirPath, { withFileTypes: true });
          const subDirs = entries
            .filter((e) => e.isDirectory() && !shouldIgnoreEntry(e.name))
            .sort((a, b) => naturalSort(a.name, b.name));
          for (const sub of subDirs) {
            const child = await buildNode(path.posix.join(dirPath, sub.name), depth + 1);
            if (child) children.push(child);
          }
        } catch {
          // ignore unreadable directories
        }
      }

      return {
        name: getBaseName(dirPath) || dirPath,
        path: dirPath,
        children,
      };
    };

    if (!requestedPath || !requestedPath.trim()) {
      const nodes: TreeNode[] = [];
      for (const root of profile.allowedPaths) {
        const node = await buildNode(normalizeMediaPath(root), 0);
        if (node) nodes.push(node);
      }
      return nodes;
    }

    const normalized = normalizeMediaPath(requestedPath);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }
    const node = await buildNode(normalized, 0);
    return node ? [node] : [];
  }

  static async listPins(profile: AuthenticatedProfile): Promise<PinnedFolder[]> {
    const [pinsRes, thumbMap] = await Promise.all([
      pool.query<PinRow>(
        'SELECT id, folder_path, display_name, created_at FROM pinned_folders WHERE profile_id = $1 ORDER BY created_at DESC',
        [profile.id]
      ),
      ExplorerService.getThumbnailMap(profile.id),
    ]);

    return pinsRes.rows
      .filter((row) => AuthService.isPathAllowed(row.folder_path, profile.allowedPaths))
      .map((row) => {
        const normalized = normalizeMediaPath(row.folder_path);
        return {
          id: Number(row.id),
          folderPath: normalized,
          displayName: row.display_name || getBaseName(normalized) || normalized,
          thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, MEDIA_ITEM_TYPE.FOLDER, thumbMap),
          createdAt: row.created_at.toISOString(),
        };
      });
  }

  static async pinFolder(
    profile: AuthenticatedProfile,
    folderPath: string,
    displayName?: string
  ): Promise<PinnedFolder> {
    const normalized = normalizeMediaPath(folderPath);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }
    const res = await pool.query<PinRow>(
      `INSERT INTO pinned_folders (profile_id, folder_path, display_name)
       VALUES ($1, $2, $3)
       ON CONFLICT (profile_id, folder_path)
       DO UPDATE SET display_name = COALESCE(EXCLUDED.display_name, pinned_folders.display_name)
       RETURNING id, folder_path, display_name, created_at`,
      [profile.id, normalized, displayName?.trim() || null]
    );
    const row = res.rows[0];
    const thumbMap = await ExplorerService.getThumbnailMap(profile.id);
    return {
      id: Number(row.id),
      folderPath: normalized,
      displayName: row.display_name || getBaseName(normalized) || normalized,
      thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, MEDIA_ITEM_TYPE.FOLDER, thumbMap),
      createdAt: row.created_at.toISOString(),
    };
  }

  static async unpinFolder(profile: AuthenticatedProfile, folderPath: string): Promise<void> {
    const normalized = normalizeMediaPath(folderPath);
    await pool.query(
      'DELETE FROM pinned_folders WHERE profile_id = $1 AND folder_path = $2',
      [profile.id, normalized]
    );
  }

  static async setThumbnail(
    profile: AuthenticatedProfile,
    targetPath: string,
    thumbnailUrl: string
  ): Promise<void> {
    const normalized = normalizeMediaPath(targetPath);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }
    await ThumbnailService.saveCustomThumbnail(profile.id, normalized, thumbnailUrl);
  }

  static async deleteThumbnail(_profile: AuthenticatedProfile, targetPath: string): Promise<void> {
    const normalized = normalizeMediaPath(targetPath);
    await ThumbnailService.deleteThumbnail(normalized);
  }

  static async listBookmarks(profile: AuthenticatedProfile): Promise<BookmarkCollection[]> {
    const [res, thumbMap] = await Promise.all([
      pool.query<{ collection_title: string; video_path: string; created_at: Date }>(
        `SELECT collection_title, video_path, created_at
         FROM video_bookmarks
         WHERE profile_id = $1
         ORDER BY collection_title ASC, created_at DESC`,
        [profile.id]
      ),
      ExplorerService.getThumbnailMap(),
    ]);

    const grouped = new Map<string, BookmarkVideoItem[]>();
    for (const row of res.rows) {
      const normalized = normalizeMediaPath(row.video_path);
      if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) continue;
      const folderPath = getParentPath(normalized);
      const item: BookmarkVideoItem = {
        videoPath: normalized,
        title: getBaseName(normalized),
        folderPath,
        folderName: getBaseName(folderPath) || folderPath,
        thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, MEDIA_ITEM_TYPE.VIDEO, thumbMap),
        createdAt: row.created_at.toISOString(),
      };
      const list = grouped.get(row.collection_title) ?? [];
      list.push(item);
      grouped.set(row.collection_title, list);
    }

    return Array.from(grouped.entries()).map(([title, items]) => ({ title, items }));
  }

  static async addBookmark(
    profile: AuthenticatedProfile,
    videoPath: string,
    collectionTitle: string
  ): Promise<void> {
    const normalized = normalizeMediaPath(videoPath);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }
    const title = collectionTitle.trim();
    if (!title) {
      const err = new Error('collectionTitle is required') as Error & { status?: number };
      err.status = 400;
      throw err;
    }
    await pool.query(
      `INSERT INTO video_bookmarks (profile_id, collection_title, video_path)
       VALUES ($1, $2, $3)
       ON CONFLICT (profile_id, collection_title, video_path) DO NOTHING`,
      [profile.id, title, normalized]
    );
  }

  static async removeBookmark(
    profile: AuthenticatedProfile,
    videoPath: string,
    collectionTitle: string
  ): Promise<void> {
    const normalized = normalizeMediaPath(videoPath);
    await pool.query(
      'DELETE FROM video_bookmarks WHERE profile_id = $1 AND collection_title = $2 AND video_path = $3',
      [profile.id, collectionTitle.trim(), normalized]
    );
  }

  static async getRecentVideos(profile: AuthenticatedProfile): Promise<RecentVideoItem[]> {
    const oneWeekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const candidates: Array<{ path: string; createdMs: number }> = [];
    const seen = new Set<string>();
    let scannedCount = 0;
    const MAX_SCAN = 3000;

    const walk = async (dirPath: string, depth: number) => {
      if (depth > 6 || scannedCount >= MAX_SCAN) return;
      let entries;
      try {
        entries = await fs.readdir(dirPath, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (scannedCount >= MAX_SCAN) break;
        if (shouldIgnoreEntry(entry.name)) continue;
        const fullPath = path.posix.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath, depth + 1);
        } else if (entry.isFile() && isSupportedVideo(entry.name)) {
          scannedCount++;
          if (seen.has(fullPath)) continue;
          seen.add(fullPath);
          try {
            const stat = await fs.stat(fullPath);
            const createdMs = stat.birthtimeMs > 0 ? Math.min(stat.birthtimeMs, stat.mtimeMs) : stat.mtimeMs;
            if (createdMs >= oneWeekAgoMs) {
              candidates.push({ path: fullPath, createdMs });
            }
          } catch {
            // ignore stat error
          }
        }
      }
    };

    for (const root of profile.allowedPaths) {
      await walk(normalizeMediaPath(root), 0);
    }

    if (candidates.length === 0) return [];

    // Shuffle candidates and pick up to 5
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    const picked = candidates.slice(0, 5);
    const thumbMap = await ExplorerService.getThumbnailMap();

    return picked.map((c) => {
      const folderPath = getParentPath(c.path);
      return {
        path: c.path,
        title: getBaseName(c.path),
        folderPath,
        folderName: getBaseName(folderPath) || folderPath,
        thumbnailUrl: ExplorerService.resolveThumbnailUrl(c.path, MEDIA_ITEM_TYPE.VIDEO, thumbMap),
        createdAt: new Date(c.createdMs).toISOString(),
      };
    });
  }
}
