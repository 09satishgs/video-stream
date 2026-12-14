import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Response } from 'express';
import { config } from '../config.js';
import { pool } from '../db/index.js';
import { isSupportedVideo, normalizeMediaPath } from '../utils/pathUtils.js';

const execFileAsync = promisify(execFile);

const MAX_CUSTOM_IMAGE_BYTES = 10 * 1024 * 1024;
const SCHEDULER_INTERVAL_MS = 6 * 60 * 60 * 1000;
const IGNORED_NAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  '@eaDir',
  '$RECYCLE.BIN',
  'System Volume Information',
]);

export interface ThumbnailJobStatus {
  isRunning: boolean;
  lastRunAt: string | null;
  lastGeneratedCount: number;
  lastErrorCount: number;
}

export class ThumbnailService {
  private static isRunning = false;
  private static lastRunAt: string | null = null;
  private static lastGeneratedCount = 0;
  private static lastErrorCount = 0;

  static getStatus(): ThumbnailJobStatus {
    return {
      isRunning: ThumbnailService.isRunning,
      lastRunAt: ThumbnailService.lastRunAt,
      lastGeneratedCount: ThumbnailService.lastGeneratedCount,
      lastErrorCount: ThumbnailService.lastErrorCount,
    };
  }

  static async ensureDir(): Promise<void> {
    await fs.mkdir(config.thumbnailsDir, { recursive: true });
  }

  private static async deleteLocalFile(fileName: string | null | undefined): Promise<void> {
    if (!fileName) return;
    const safeName = path.posix.basename(fileName);
    const fullPath = path.join(config.thumbnailsDir, safeName);
    try {
      await fs.unlink(fullPath);
    } catch {
      // ignore if already removed
    }
  }

  private static async getVideoDurationSeconds(videoPath: string): Promise<number> {
    try {
      const { stdout } = await execFileAsync(
        'ffprobe',
        [
          '-v',
          'error',
          '-show_entries',
          'format=duration',
          '-of',
          'default=noprint_wrappers=1:nokey=1',
          videoPath,
        ],
        { timeout: 15000 }
      );
      const parsed = Number.parseFloat(stdout.trim());
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private static async captureSnapshot(videoPath: string, outputFilePath: string): Promise<void> {
    const duration = await ThumbnailService.getVideoDurationSeconds(videoPath);
    const seekSeconds = duration > 0 ? Math.max(1, Math.floor(duration * 0.15)) : 5;

    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-ss',
        String(seekSeconds),
        '-i',
        videoPath,
        '-frames:v',
        '1',
        '-q:v',
        '4',
        '-vf',
        'scale=640:-1',
        outputFilePath,
      ],
      { timeout: 30000 }
    );
  }

  private static async collectAllVideoPaths(): Promise<string[]> {
    const videos: string[] = [];
    const walk = async (dirPath: string, depth: number) => {
      if (depth > 8) return;
      let entries;
      try {
        entries = await fs.readdir(dirPath, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (
          entry.name.startsWith('.') ||
          entry.name.startsWith('._') ||
          IGNORED_NAMES.has(entry.name)
        ) {
          continue;
        }
        const fullPath = path.posix.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          await walk(fullPath, depth + 1);
        } else if (entry.isFile() && isSupportedVideo(entry.name)) {
          videos.push(normalizeMediaPath(fullPath));
        }
      }
    };

    await walk(config.mediaDir, 0);
    return videos;
  }

  static async generateMissing(): Promise<ThumbnailJobStatus> {
    if (ThumbnailService.isRunning) {
      return ThumbnailService.getStatus();
    }

    ThumbnailService.isRunning = true;
    let generated = 0;
    let errors = 0;

    try {
      await ThumbnailService.ensureDir();
      const allVideos = await ThumbnailService.collectAllVideoPaths();

      // Query unique video paths that already have a thumbnail (auto or custom)
      const existingRes = await pool.query<{ target_path: string }>(
        'SELECT DISTINCT target_path FROM media_thumbnails WHERE file_name IS NOT NULL'
      );
      const existingSet = new Set(
        existingRes.rows.map((r) => normalizeMediaPath(r.target_path))
      );

      const missing = allVideos.filter((v) => !existingSet.has(v));
      if (missing.length > 0) {
        console.log(`[ThumbnailService] Generating thumbnails for ${missing.length} video(s)...`);
      }

      for (const videoPath of missing) {
        const hashName = `${crypto.randomBytes(16).toString('hex')}.jpg`;
        const outputPath = path.join(config.thumbnailsDir, hashName);

        try {
          await ThumbnailService.captureSnapshot(videoPath, outputPath);
          const thumbUrl = `/api/stream/video/thumbnail?path=${encodeURIComponent(
            videoPath
          )}&v=${encodeURIComponent(hashName)}`;

          await pool.query(
            `INSERT INTO media_thumbnails (profile_id, target_path, thumbnail_url, file_name, is_custom, updated_at)
             VALUES (NULL, $1, $2, $3, FALSE, NOW())
             ON CONFLICT (target_path) DO NOTHING`,
            [videoPath, thumbUrl, hashName]
          );
          generated++;
        } catch (err) {
          errors++;
          await ThumbnailService.deleteLocalFile(hashName);
          console.warn(`[ThumbnailService] Failed for ${videoPath}:`, (err as Error).message);
        }
      }

      ThumbnailService.lastGeneratedCount = generated;
      ThumbnailService.lastErrorCount = errors;
      ThumbnailService.lastRunAt = new Date().toISOString();
      if (generated > 0 || errors > 0) {
        console.log(
          `[ThumbnailService] Done: ${generated} generated, ${errors} failed.`
        );
      }
    } finally {
      ThumbnailService.isRunning = false;
    }

    return ThumbnailService.getStatus();
  }

  static async saveCustomThumbnail(
    profileId: string,
    targetPath: string,
    sourceUrl: string
  ): Promise<void> {
    const normalized = normalizeMediaPath(targetPath);
    await ThumbnailService.ensureDir();

    const res = await fetch(sourceUrl.trim(), {
      signal: AbortSignal.timeout(15000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok) {
      throw new Error(`Failed to download thumbnail image (HTTP ${res.status})`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      throw new Error('URL did not return a valid image');
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_CUSTOM_IMAGE_BYTES) {
      throw new Error('Downloaded image is empty or exceeds 10MB limit');
    }

    let ext = 'jpg';
    if (contentType.includes('png')) ext = 'png';
    else if (contentType.includes('webp')) ext = 'webp';
    else if (contentType.includes('gif')) ext = 'gif';

    const newFileName = `${crypto.randomBytes(16).toString('hex')}.${ext}`;
    const destPath = path.join(config.thumbnailsDir, newFileName);
    await fs.writeFile(destPath, Buffer.from(arrayBuf));

    // Delete any existing (auto-generated or previous custom) thumbnail file
    const prevRes = await pool.query<{ file_name: string | null }>(
      'SELECT file_name FROM media_thumbnails WHERE target_path = $1',
      [normalized]
    );
    const oldFileName = prevRes.rows[0]?.file_name;

    const thumbUrl = `/api/stream/video/thumbnail?path=${encodeURIComponent(
      normalized
    )}&v=${encodeURIComponent(newFileName)}`;

    await pool.query(
      `INSERT INTO media_thumbnails (profile_id, target_path, thumbnail_url, file_name, is_custom, updated_at)
       VALUES ($1, $2, $3, $4, TRUE, NOW())
       ON CONFLICT (target_path)
       DO UPDATE SET
         profile_id = EXCLUDED.profile_id,
         thumbnail_url = EXCLUDED.thumbnail_url,
         file_name = EXCLUDED.file_name,
         is_custom = TRUE,
         updated_at = NOW()`,
      [profileId, normalized, thumbUrl, newFileName]
    );

    if (oldFileName && oldFileName !== newFileName) {
      await ThumbnailService.deleteLocalFile(oldFileName);
    }
  }

  static async deleteThumbnail(targetPath: string): Promise<void> {
    const normalized = normalizeMediaPath(targetPath);
    const prevRes = await pool.query<{ file_name: string | null }>(
      'SELECT file_name FROM media_thumbnails WHERE target_path = $1',
      [normalized]
    );
    const oldFileName = prevRes.rows[0]?.file_name;

    await pool.query('DELETE FROM media_thumbnails WHERE target_path = $1', [normalized]);
    await ThumbnailService.deleteLocalFile(oldFileName);

    // If it was a video, regenerate its auto thumbnail in the background
    if (isSupportedVideo(normalized)) {
      setTimeout(() => {
        void ThumbnailService.generateMissing();
      }, 200);
    }
  }

  static async serveThumbnailFile(targetPath: string, res: Response): Promise<boolean> {
    const normalized = normalizeMediaPath(targetPath);
    const rowRes = await pool.query<{ file_name: string | null }>(
      'SELECT file_name FROM media_thumbnails WHERE target_path = $1',
      [normalized]
    );
    const fileName = rowRes.rows[0]?.file_name;
    if (!fileName) return false;

    const safeName = path.posix.basename(fileName);
    const fullPath = path.join(config.thumbnailsDir, safeName);
    try {
      const data = await fs.readFile(fullPath);
      const ext = path.extname(safeName).toLowerCase();
      let mime = 'image/jpeg';
      if (ext === '.png') mime = 'image/png';
      else if (ext === '.webp') mime = 'image/webp';
      else if (ext === '.gif') mime = 'image/gif';

      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(data);
      return true;
    } catch {
      return false;
    }
  }

  static startScheduler(): void {
    const initialTimer = setTimeout(() => {
      void ThumbnailService.generateMissing();
    }, 30_000);
    initialTimer.unref();

    const intervalTimer = setInterval(() => {
      void ThumbnailService.generateMissing();
    }, SCHEDULER_INTERVAL_MS);
    intervalTimer.unref();
  }
}
