import { Router } from 'express';
import { AuthService } from '../services/AuthService.js';
import { PlaybackService } from '../services/PlaybackService.js';

export const playbackRouter = Router();

playbackRouter.use(AuthService.requireAuth);

playbackRouter.get('/playback/continue', async (req, res, next) => {
  try {
    const items = await PlaybackService.getContinueWatching(req.profile!);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

playbackRouter.post('/playback/progress', async (req, res, next) => {
  try {
    const {
      path,
      positionSeconds,
      durationSeconds,
      audioTrackIndex,
      subtitleTrackIndex,
    } = req.body ?? {};
    if (!path || typeof path !== 'string') {
      res.status(400).json({ error: 'path is required' });
      return;
    }
    await PlaybackService.saveProgress(req.profile!, {
      path,
      positionSeconds,
      durationSeconds,
      audioTrackIndex,
      subtitleTrackIndex,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

playbackRouter.get('/playback/history', async (req, res, next) => {
  try {
    const items = await PlaybackService.getHistory(req.profile!);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

playbackRouter.delete('/playback/history', async (req, res, next) => {
  try {
    const targetPath = typeof req.query.path === 'string' ? req.query.path : undefined;
    const includeProgress = req.query.includeProgress === 'true' || req.query.includeProgress === '1';
    await PlaybackService.deleteHistory(req.profile!, targetPath, includeProgress);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
