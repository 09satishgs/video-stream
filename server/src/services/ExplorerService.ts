import fs from 'node:fs/promises';
import path from 'node:path';
import { pool } from '../db/index.js';
import type { AuthenticatedProfile } from './AuthService.js';
import { AuthService } from './AuthService.js';
import {
  getBaseName,
  isSupportedVideo,
  naturalSort,
  normalizeMediaPath,
} from '../utils/pathUtils.js';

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

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', '@eaDir', '$RECYCLE.BIN', 'System Volume Information']);

function shouldIgnoreEntry(name: string): boolean {
  return name.startsWith('.') || name.startsWith('._') || IGNORED_NAMES.has(name);
}

export class ExplorerService {
  static async getThumbnailMap(profileId: string): Promise<Map<string, string>> {
    const res = await pool.query<ThumbnailRow>(
      'SELECT target_path, thumbnail_url FROM media_thumbnails WHERE profile_id = $1',
      [profileId]
    );
    const map = new Map<string, string>();
    for (const row of res.rows) {
      map.set(normalizeMediaPath(row.target_path), row.thumbnail_url);
    }
    return map;
  }

  static resolveThumbnailUrl(
    targetPath: string,
    type: 'folder' | 'video',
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

    if (type === 'video') {
      return `/api/stream/video/thumbnail?path=${encodeURIComponent(normalized)}`;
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
              type: 'folder',
              isPinned: pinnedSet.has(normalized),
              thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, 'folder', thumbMap),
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
      const err = new Error('Access denied to requested path') as Error & { status?: number };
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
          type: 'folder',
          isPinned: pinnedSet.has(fullPath),
          thumbnailUrl: ExplorerService.resolveThumbnailUrl(fullPath, 'folder', thumbMap),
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
          type: 'video',
          sizeBytes,
          modifiedAt,
          thumbnailUrl: ExplorerService.resolveThumbnailUrl(fullPath, 'video', thumbMap),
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
      const err = new Error('Access denied') as Error & { status?: number };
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
          thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, 'folder', thumbMap),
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
      const err = new Error('Access denied') as Error & { status?: number };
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
      thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, 'folder', thumbMap),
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
      const err = new Error('Access denied') as Error & { status?: number };
      err.status = 403;
      throw err;
    }
    await pool.query(
      `INSERT INTO media_thumbnails (profile_id, target_path, thumbnail_url, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (profile_id, target_path)
       DO UPDATE SET thumbnail_url = EXCLUDED.thumbnail_url, updated_at = NOW()`,
      [profile.id, normalized, thumbnailUrl.trim()]
    );
  }

  static async deleteThumbnail(profile: AuthenticatedProfile, targetPath: string): Promise<void> {
    const normalized = normalizeMediaPath(targetPath);
    await pool.query(
      'DELETE FROM media_thumbnails WHERE profile_id = $1 AND target_path = $2',
      [profile.id, normalized]
    );
  }
}
