import { Router } from 'express';
import { AuthService } from '../services/AuthService.js';
import { StreamingService } from '../services/StreamingService.js';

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
    const nextVideo = await StreamingService.getNextVideo(req.profile!, videoPath);
    res.json({ next: nextVideo });
  } catch (err) {
    next(err);
  }
});
