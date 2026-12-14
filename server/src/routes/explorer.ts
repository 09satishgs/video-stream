import { Router } from 'express';
import { AuthService } from '../services/AuthService.js';
import { ExplorerService } from '../services/ExplorerService.js';

export const explorerRouter = Router();

explorerRouter.use(AuthService.requireAuth);

explorerRouter.get('/explorer', async (req, res, next) => {
  try {
    const requestedPath = typeof req.query.path === 'string' ? req.query.path : undefined;
    const result = await ExplorerService.listDirectory(req.profile!, requestedPath);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

explorerRouter.get('/explorer/tree', async (req, res, next) => {
  try {
    const requestedPath = typeof req.query.path === 'string' ? req.query.path : undefined;
    const tree = await ExplorerService.getTree(req.profile!, requestedPath);
    res.json({ tree });
  } catch (err) {
    next(err);
  }
});

explorerRouter.get('/explorer/pins', async (req, res, next) => {
  try {
    const pins = await ExplorerService.listPins(req.profile!);
    res.json({ pins });
  } catch (err) {
    next(err);
  }
});

explorerRouter.post('/explorer/pins', async (req, res, next) => {
  try {
    const { folderPath, displayName } = req.body ?? {};
    if (!folderPath || typeof folderPath !== 'string') {
      res.status(400).json({ error: 'folderPath is required' });
      return;
    }
    const pin = await ExplorerService.pinFolder(req.profile!, folderPath, displayName);
    res.status(201).json({ pin });
  } catch (err) {
    next(err);
  }
});

explorerRouter.delete('/explorer/pins', async (req, res, next) => {
  try {
    const folderPath =
      (typeof req.query.folderPath === 'string' ? req.query.folderPath : undefined) ||
      (typeof req.body?.folderPath === 'string' ? req.body.folderPath : undefined);
    if (!folderPath) {
      res.status(400).json({ error: 'folderPath is required' });
      return;
    }
    await ExplorerService.unpinFolder(req.profile!, folderPath);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

explorerRouter.post('/explorer/thumbnail', async (req, res, next) => {
  try {
    const { targetPath, thumbnailUrl } = req.body ?? {};
    if (!targetPath || !thumbnailUrl) {
      res.status(400).json({ error: 'targetPath and thumbnailUrl are required' });
      return;
    }
    await ExplorerService.setThumbnail(req.profile!, targetPath, thumbnailUrl);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

explorerRouter.delete('/explorer/thumbnail', async (req, res, next) => {
  try {
    const targetPath =
      (typeof req.query.targetPath === 'string' ? req.query.targetPath : undefined) ||
      (typeof req.body?.targetPath === 'string' ? req.body.targetPath : undefined);
    if (!targetPath) {
      res.status(400).json({ error: 'targetPath is required' });
      return;
    }
    await ExplorerService.deleteThumbnail(req.profile!, targetPath);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

explorerRouter.get('/explorer/recent', async (req, res, next) => {
  try {
    const items = await ExplorerService.getRecentVideos(req.profile!);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

explorerRouter.get('/explorer/bookmarks', async (req, res, next) => {
  try {
    const collections = await ExplorerService.listBookmarks(req.profile!);
    res.json({ collections });
  } catch (err) {
    next(err);
  }
});

explorerRouter.post('/explorer/bookmarks', async (req, res, next) => {
  try {
    const { videoPath, collectionTitle } = req.body ?? {};
    if (!videoPath || !collectionTitle) {
      res.status(400).json({ error: 'videoPath and collectionTitle are required' });
      return;
    }
    await ExplorerService.addBookmark(req.profile!, videoPath, collectionTitle);
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

explorerRouter.delete('/explorer/bookmarks', async (req, res, next) => {
  try {
    const videoPath = typeof req.query.videoPath === 'string' ? req.query.videoPath : '';
    const collectionTitle =
      typeof req.query.collectionTitle === 'string' ? req.query.collectionTitle : '';
    if (!videoPath || !collectionTitle) {
      res.status(400).json({ error: 'videoPath and collectionTitle are required' });
      return;
    }
    await ExplorerService.removeBookmark(req.profile!, videoPath, collectionTitle);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
