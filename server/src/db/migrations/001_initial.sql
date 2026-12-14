CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  pin_hash TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  allowed_paths JSONB NOT NULL DEFAULT '["/media"]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  device_label TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_profile_id ON sessions(profile_id);

CREATE TABLE IF NOT EXISTS playback_progress (
  id BIGSERIAL PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  video_path TEXT NOT NULL,
  position_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
  audio_track_index INTEGER,
  subtitle_track_index INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(profile_id, video_path)
);

CREATE INDEX IF NOT EXISTS idx_playback_progress_profile_updated
  ON playback_progress(profile_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS watch_history (
  id BIGSERIAL PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  video_path TEXT NOT NULL,
  watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(profile_id, video_path)
);

CREATE INDEX IF NOT EXISTS idx_watch_history_profile_watched
  ON watch_history(profile_id, watched_at DESC);

CREATE TABLE IF NOT EXISTS pinned_folders (
  id BIGSERIAL PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  folder_path TEXT NOT NULL,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(profile_id, folder_path)
);

CREATE TABLE IF NOT EXISTS media_thumbnails (
  id BIGSERIAL PRIMARY KEY,
  profile_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,
  target_path TEXT NOT NULL UNIQUE,
  thumbnail_url TEXT NOT NULL,
  file_name TEXT,
  is_custom BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS video_bookmarks (
  id BIGSERIAL PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  collection_title TEXT NOT NULL,
  video_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(profile_id, collection_title, video_path)
);

CREATE INDEX IF NOT EXISTS idx_video_bookmarks_profile_title
  ON video_bookmarks(profile_id, collection_title, created_at DESC);
