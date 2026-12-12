import { Router } from 'express';
import { AuthService } from '../services/AuthService.js';

export const authRouter = Router();

authRouter.get('/profiles', async (_req, res, next) => {
  try {
    const profiles = await AuthService.listPublicProfiles();
    res.json({ profiles });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/login', async (req, res, next) => {
  try {
    const { profileId, pin, deviceLabel } = req.body ?? {};
    if (!profileId || typeof profileId !== 'string') {
      res.status(400).json({ error: 'profileId is required' });
      return;
    }

    const result = await AuthService.login(profileId, pin, deviceLabel);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/auth/logout', AuthService.requireAuth, async (req, res, next) => {
  try {
    if (req.sessionToken) {
      await AuthService.logout(req.sessionToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/auth/me', AuthService.requireAuth, (req, res) => {
  res.json({ profile: req.profile });
});
