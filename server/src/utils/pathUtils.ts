import path from 'node:path';
import { config } from '../config.js';

const SUPPORTED_VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.avi',
  '.mov',
  '.webm',
  '.m4v',
  '.ts',
  '.m2ts',
  '.flv',
  '.wmv',
  '.mpg',
  '.mpeg',
  '.3gp',
  '.ogv',
]);

export function normalizeMediaPath(inputPath: string): string {
  const cleaned = inputPath.replace(/\\/g, '/').trim();
  const normalized = path.posix.normalize(cleaned.startsWith('/') ? cleaned : `/${cleaned}`);
  if (normalized.length > 1 && normalized.endsWith('/')) {
    return normalized.slice(0, -1);
  }
  return normalized;
}

export function isWithinMediaDir(normalizedPath: string): boolean {
  const base = config.mediaDir;
  return normalizedPath === base || normalizedPath.startsWith(`${base}/`);
}

export function isPathAllowed(requestedPath: string, allowedPaths: string[]): boolean {
  const normalized = normalizeMediaPath(requestedPath);
  if (!isWithinMediaDir(normalized)) {
    return false;
  }
  return allowedPaths.some((allowed) => {
    const normAllowed = normalizeMediaPath(allowed);
    if (!isWithinMediaDir(normAllowed)) {
      return false;
    }
    return normalized === normAllowed || normalized.startsWith(`${normAllowed}/`);
  });
}

export function isSupportedVideo(filename: string): boolean {
  const ext = path.posix.extname(filename).toLowerCase();
  return SUPPORTED_VIDEO_EXTENSIONS.has(ext);
}

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function naturalSort(a: string, b: string): number {
  return naturalCollator.compare(a, b);
}

export function getParentPath(mediaPath: string): string {
  const normalized = normalizeMediaPath(mediaPath);
  return path.posix.dirname(normalized);
}

export const IGNORED_NAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  '@eaDir',
  '$RECYCLE.BIN',
  'System Volume Information',
]);

export function shouldIgnoreEntry(name: string): boolean {
  return name.startsWith('.') || name.startsWith('._') || IGNORED_NAMES.has(name);
}

export function getBaseName(mediaPath: string): string {
  const normalized = normalizeMediaPath(mediaPath);
  return path.posix.basename(normalized);
}
