import { pool } from '../db/index.js';

export type TrackType = 'audio' | 'subtitle';

export interface CandidateTrack {
  index: number;
  title: string;
  isDefault?: boolean;
}

const HISTORY_LIMIT = 32; // 40 + 30 + 30*1 = 100 total weight

export class TrackPreferenceService {
  static async recordSelection(
    profileId: string,
    trackType: TrackType,
    trackTitle: string
  ): Promise<void> {
    const cleaned = trackTitle.trim();
    if (!cleaned) return;

    await pool.query(
      `INSERT INTO track_selection_history (profile_id, track_type, track_title)
       VALUES ($1, $2, $3)`,
      [profileId, trackType, cleaned]
    );

    // Keep rolling window of last HISTORY_LIMIT selections per profile & track_type
    await pool.query(
      `DELETE FROM track_selection_history
       WHERE profile_id = $1 AND track_type = $2
         AND id NOT IN (
           SELECT id FROM track_selection_history
           WHERE profile_id = $1 AND track_type = $2
           ORDER BY selected_at DESC, id DESC
           LIMIT $3
         )`,
      [profileId, trackType, HISTORY_LIMIT]
    );
  }

  private static async getRankedWeights(
    profileId: string,
    trackType: TrackType
  ): Promise<Map<string, number>> {
    const res = await pool.query<{ track_title: string }>(
      `SELECT track_title
       FROM track_selection_history
       WHERE profile_id = $1 AND track_type = $2
       ORDER BY selected_at DESC, id DESC
       LIMIT $3`,
      [profileId, trackType, HISTORY_LIMIT]
    );

    const scores = new Map<string, number>();
    res.rows.forEach((row, idx) => {
      const key = row.track_title.trim().toLowerCase();
      const weight = idx === 0 ? 40 : idx === 1 ? 30 : 1;
      scores.set(key, (scores.get(key) ?? 0) + weight);
    });
    return scores;
  }

  static async resolveBestTrack(
    profileId: string,
    trackType: TrackType,
    candidates: CandidateTrack[]
  ): Promise<number | null> {
    if (candidates.length === 0) return null;

    const weights = await TrackPreferenceService.getRankedWeights(profileId, trackType);
    if (weights.size === 0) {
      if (trackType === 'audio') {
        return candidates.find((c) => c.isDefault)?.index ?? candidates[0].index;
      }
      return null; // Subtitles default to Off when no history match
    }

    let bestIndex: number | null = null;
    let bestScore = -1;

    for (const c of candidates) {
      const key = c.title.trim().toLowerCase();
      const score = weights.get(key);
      if (score !== undefined && score > bestScore) {
        bestScore = score;
        bestIndex = c.index;
      }
    }

    if (bestIndex !== null) {
      return bestIndex;
    }

    if (trackType === 'audio') {
      return candidates.find((c) => c.isDefault)?.index ?? candidates[0].index;
    }
    return null;
  }
}
