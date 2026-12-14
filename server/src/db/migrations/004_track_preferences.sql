CREATE TABLE IF NOT EXISTS track_selection_history (
  id BIGSERIAL PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  track_type TEXT NOT NULL CHECK (track_type IN ('audio', 'subtitle')),
  track_title TEXT NOT NULL,
  selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_track_selection_history_profile_type_time
  ON track_selection_history(profile_id, track_type, selected_at DESC, id DESC);
