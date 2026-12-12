import { Router } from 'express';
import { config } from '../config.js';
import { pool } from '../db/index.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req, res) => {
  let dbOk = false;
  let jellyfinOk = false;

  try {
    await pool.query('SELECT 1');
    dbOk = true;
  } catch {
    dbOk = false;
  }

  try {
    const jfRes = await fetch(`${config.jellyfinUrl}/System/Ping`, {
      signal: AbortSignal.timeout(3000),
    });
    jellyfinOk = jfRes.ok;
  } catch {
    jellyfinOk = false;
  }

  const status = dbOk ? (jellyfinOk ? 'ok' : 'degraded') : 'error';
  res.status(dbOk ? 200 : 503).json({
    status,
    postgres: dbOk,
    jellyfin: jellyfinOk,
  });
});
