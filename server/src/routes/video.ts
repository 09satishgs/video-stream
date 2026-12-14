import { Router } from 'express';
import { AuthService } from '../services/AuthService.js';
import { StreamingService } from '../services/StreamingService.js';
import { ThumbnailService } from '../services/ThumbnailService.js';
import { TrackPreferenceService } from '../services/TrackPreferenceService.js';

export const videoRouter = Router();

videoRouter.use(AuthService.requireAuth);

videoRouter.get('/video/metadata', async (req, res, next) => {
  try {
    const videoPath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!videoPath) {
      res.status(400).json({ error: 'path query parameter is required' });
      return;
    }
    const metadata = await StreamingService.getMetadata(req.profile!, videoPath);
    res.json(metadata);
  } catch (err) {
    next(err);
  }
});

videoRouter.post('/video/play-url', async (req, res, next) => {
  try {
    const { path: videoPath, startTime, audioTrack, subtitleTrack, mode } = req.body ?? {};
    if (!videoPath || typeof videoPath !== 'string') {
      res.status(400).json({ error: 'path is required' });
      return;
    }
    const result = await StreamingService.getPlayUrl(req.profile!, req.sessionToken!, {
      path: videoPath,
      startTime,
      audioTrack,
      subtitleTrack,
      mode,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

videoRouter.all('/video/proxy/*', async (req, res, next) => {
  try {
    await StreamingService.proxyStream(req, res);
  } catch (err) {
    next(err);
  }
});

videoRouter.get('/video/thumbnail', async (req, res, next) => {
  try {
    await StreamingService.serveThumbnail(req, res);
  } catch (err) {
    next(err);
  }
});

videoRouter.get('/video/next', async (req, res, next) => {
  try {
    const videoPath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!videoPath) {
      res.status(400).json({ error: 'path query parameter is required' });
      return;
    }
    const adjacent = await StreamingService.getAdjacentVideos(req.profile!, videoPath);
    res.json(adjacent);
  } catch (err) {
    next(err);
  }
});

videoRouter.post('/video/resolve-tracks', async (req, res, next) => {
  try {
    const { audioTracks, subtitleTracks } = req.body ?? {};
    const [audioTrackIndex, subtitleTrackIndex] = await Promise.all([
      TrackPreferenceService.resolveBestTrack(
        req.profile!.id,
        'audio',
        Array.isArray(audioTracks) ? audioTracks : []
      ),
      TrackPreferenceService.resolveBestTrack(
        req.profile!.id,
        'subtitle',
        Array.isArray(subtitleTracks) ? subtitleTracks : []
      ),
    ]);
    res.json({ audioTrackIndex, subtitleTrackIndex });
  } catch (err) {
    next(err);
  }
});

videoRouter.post('/video/track-preference', async (req, res, next) => {
  try {
    const { trackType, title } = req.body ?? {};
    if ((trackType !== 'audio' && trackType !== 'subtitle') || typeof title !== 'string') {
      res.status(400).json({ error: 'trackType (audio|subtitle) and title are required' });
      return;
    }
    await TrackPreferenceService.recordSelection(req.profile!.id, trackType, title);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

videoRouter.post('/video/sync', async (_req, res, next) => {
  try {
    await StreamingService.refreshLibrary();
    // Trigger thumbnail generation 10s after Jellyfin library refresh
    const timer = setTimeout(() => {
      void ThumbnailService.generateMissing();
    }, 10_000);
    timer.unref();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

videoRouter.post('/video/thumbnails/generate', (_req, res) => {
  void ThumbnailService.generateMissing();
  res.status(202).json(ThumbnailService.getStatus());
});

videoRouter.get('/video/thumbnails/status', (_req, res) => {
  res.json(ThumbnailService.getStatus());
});
