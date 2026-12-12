import { Router } from 'express';
import { AuthService } from '../services/AuthService.js';
import { ImageSearchService } from '../services/ImageSearchService.js';

export const searchRouter = Router();

searchRouter.use(AuthService.requireAuth);

searchRouter.get('/search-images', async (req, res, next) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    if (!query.trim()) {
      res.json({ results: [] });
      return;
    }
    const results = await ImageSearchService.searchImages(query);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});
