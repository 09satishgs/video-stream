import path from 'node:path';

export interface AppConfig {
  port: number;
  mediaDir: string;
  thumbnailsDir: string;
  databaseUrl: string;
  jellyfinUrl: string;
  jellyfinApiKey: string;
  jellyfinLibraryId: string;
  sessionSecret: string;
  initialProfilesJson: string;
  profileUpdateIndex: number;
  sessionTtlDays: number;
}

function normalizeBaseDir(dir: string): string {
  const normalized = path.posix.normalize(dir.replace(/\\/g, '/'));
  return normalized.length > 1 && normalized.endsWith('/')
    ? normalized.slice(0, -1)
    : normalized;
}

export const config: AppConfig = {
  port: Number(process.env.PORT || 3001),
  mediaDir: normalizeBaseDir(process.env.MEDIA_DIR || '/media'),
  thumbnailsDir: normalizeBaseDir(process.env.THUMBNAILS_DIR || '/data/thumbnails'),
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://hmm:hmm_dev_password@postgres:5432/video_stream',
  jellyfinUrl: (process.env.JELLYFIN_URL || 'http://jellyfin:8096').replace(/\/+$/, ''),
  jellyfinApiKey: process.env.JELLYFIN_API_KEY || '',
  jellyfinLibraryId: process.env.JELLYFIN_LIBRARY_ID || '',
  sessionSecret: process.env.SESSION_SECRET || 'dev_session_secret_change_me',
  initialProfilesJson: process.env.INITIAL_PROFILES_JSON || '',
  profileUpdateIndex: (() => {
    const raw = Number(process.env.PROFILE_UPDATE_INDEX ?? 0);
    return Number.isFinite(raw) ? Math.trunc(raw) : 0;
  })(),
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS || 30),
};
