import fs from 'node:fs/promises';
import { pool } from '../db/index.js';
import type { AuthenticatedProfile } from './AuthService.js';
import { AuthService } from './AuthService.js';
import { ExplorerService } from './ExplorerService.js';
import { getBaseName, getParentPath, normalizeMediaPath } from '../utils/pathUtils.js';
import { ERROR_MESSAGES, MEDIA_ITEM_TYPE } from '../constants.js';

export interface SaveProgressInput {
  path: string;
  positionSeconds: number;
  durationSeconds: number;
  audioTrackIndex?: number | null;
  subtitleTrackIndex?: number | null;
}

export interface ContinueWatchingItem {
  path: string;
  title: string;
  folderPath: string;
  positionSeconds: number;
  durationSeconds: number;
  audioTrackIndex: number | null;
  subtitleTrackIndex: number | null;
  thumbnailUrl: string | null;
  updatedAt: string;
}

export interface WatchHistoryItem {
  path: string;
  title: string;
  folderPath: string;
  watchedAt: string;
  positionSeconds: number;
  durationSeconds: number;
  thumbnailUrl: string | null;
}

interface ContinueRow {
  video_path: string;
  position_seconds: number;
  duration_seconds: number;
  audio_track_index: number | null;
  subtitle_track_index: number | null;
  updated_at: Date;
}

interface HistoryRow {
  video_path: string;
  watched_at: Date;
  position_seconds: number | null;
  duration_seconds: number | null;
}

export class PlaybackService {
  static async saveProgress(
    profile: AuthenticatedProfile,
    input: SaveProgressInput
  ): Promise<void> {
    const normalized = normalizeMediaPath(input.path);
    if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) {
      const err = new Error(ERROR_MESSAGES.ACCESS_DENIED) as Error & { status?: number };
      err.status = 403;
      throw err;
    }

    const pos = Math.max(0, Number(input.positionSeconds) || 0);
    const dur = Math.max(0, Number(input.durationSeconds) || 0);

    await pool.query(
      `INSERT INTO playback_progress (
         profile_id, video_path, position_seconds, duration_seconds,
         audio_track_index, subtitle_track_index, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (profile_id, video_path)
       DO UPDATE SET
         position_seconds = EXCLUDED.position_seconds,
         duration_seconds = CASE WHEN EXCLUDED.duration_seconds > 0 THEN EXCLUDED.duration_seconds ELSE playback_progress.duration_seconds END,
         audio_track_index = COALESCE(EXCLUDED.audio_track_index, playback_progress.audio_track_index),
         subtitle_track_index = EXCLUDED.subtitle_track_index,
         updated_at = NOW()`,
      [
        profile.id,
        normalized,
        pos,
        dur,
        input.audioTrackIndex ?? null,
        input.subtitleTrackIndex ?? null,
      ]
    );

    // Throttled watch_history upsert (at most once per 60 seconds)
    await pool.query(
      `INSERT INTO watch_history (profile_id, video_path, watched_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (profile_id, video_path)
       DO UPDATE SET watched_at = NOW()
       WHERE watch_history.watched_at < NOW() - INTERVAL '60 seconds'`,
      [profile.id, normalized]
    );
  }

  static async getContinueWatching(
    profile: AuthenticatedProfile
  ): Promise<ContinueWatchingItem[]> {
    const [res, thumbMap] = await Promise.all([
      pool.query<ContinueRow>(
        `SELECT video_path, position_seconds, duration_seconds,
                audio_track_index, subtitle_track_index, updated_at
         FROM playback_progress
         WHERE profile_id = $1
           AND position_seconds >= 5
           AND duration_seconds > 0
           AND (position_seconds / duration_seconds) <= 0.95
         ORDER BY updated_at DESC
         LIMIT 30`,
        [profile.id]
      ),
      ExplorerService.getThumbnailMap(profile.id),
    ]);

    const items: ContinueWatchingItem[] = [];
    for (const row of res.rows) {
      const normalized = normalizeMediaPath(row.video_path);
      if (!AuthService.isPathAllowed(normalized, profile.allowedPaths)) continue;
      try {
        const stat = await fs.stat(normalized);
        if (!stat.isFile()) continue;
      } catch {
        continue;
      }

      items.push({
        path: normalized,
        title: getBaseName(normalized),
        folderPath: getParentPath(normalized),
        positionSeconds: row.position_seconds,
        durationSeconds: row.duration_seconds,
        audioTrackIndex: row.audio_track_index,
        subtitleTrackIndex: row.subtitle_track_index,
        thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, MEDIA_ITEM_TYPE.VIDEO, thumbMap),
        updatedAt: row.updated_at.toISOString(),
      });
    }

    return items;
  }

  static async getHistory(profile: AuthenticatedProfile): Promise<WatchHistoryItem[]> {
    const [res, thumbMap] = await Promise.all([
      pool.query<HistoryRow>(
        `SELECT wh.video_path, wh.watched_at,
                pp.position_seconds, pp.duration_seconds
         FROM watch_history wh
         LEFT JOIN playback_progress pp
           ON pp.profile_id = wh.profile_id AND pp.video_path = wh.video_path
         WHERE wh.profile_id = $1
         ORDER BY wh.watched_at DESC
         LIMIT 100`,
        [profile.id]
      ),
      ExplorerService.getThumbnailMap(profile.id),
    ]);

    return res.rows
      .filter((row) => AuthService.isPathAllowed(row.video_path, profile.allowedPaths))
      .map((row) => {
        const normalized = normalizeMediaPath(row.video_path);
        return {
          path: normalized,
          title: getBaseName(normalized),
          folderPath: getParentPath(normalized),
          watchedAt: row.watched_at.toISOString(),
          positionSeconds: row.position_seconds ?? 0,
          durationSeconds: row.duration_seconds ?? 0,
          thumbnailUrl: ExplorerService.resolveThumbnailUrl(normalized, MEDIA_ITEM_TYPE.VIDEO, thumbMap),
        };
      });
  }

  static async deleteHistory(
    profile: AuthenticatedProfile,
    targetPath?: string,
    includeProgress = false
  ): Promise<void> {
    if (targetPath && targetPath.trim()) {
      const normalized = normalizeMediaPath(targetPath);
      await pool.query(
        'DELETE FROM watch_history WHERE profile_id = $1 AND video_path = $2',
        [profile.id, normalized]
      );
      if (includeProgress) {
        await pool.query(
          'DELETE FROM playback_progress WHERE profile_id = $1 AND video_path = $2',
          [profile.id, normalized]
        );
      }
      return;
    }

    await pool.query('DELETE FROM watch_history WHERE profile_id = $1', [profile.id]);
    if (includeProgress) {
      await pool.query('DELETE FROM playback_progress WHERE profile_id = $1', [profile.id]);
    }
  }
}
