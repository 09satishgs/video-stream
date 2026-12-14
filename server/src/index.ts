import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { config } from './config.js';
import { pool, runMigrations, seedInitialProfiles } from './db/index.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { explorerRouter } from './routes/explorer.js';
import { videoRouter } from './routes/video.js';
import { playbackRouter } from './routes/playback.js';
import { searchRouter } from './routes/search.js';
import { ThumbnailService } from './services/ThumbnailService.js';

async function bootstrap() {
  await runMigrations();
  await seedInitialProfiles();
  ThumbnailService.startScheduler();

  const app = express();
  app.set('trust proxy', true);
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Mount all backend APIs under /api/stream
  app.use('/api/stream', healthRouter);
  app.use('/api/stream', authRouter);
  app.use('/api/stream', explorerRouter);
  app.use('/api/stream', videoRouter);
  app.use('/api/stream', playbackRouter);
  app.use('/api/stream', searchRouter);

  // Serve built React SPA
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const publicDir = path.resolve(__dirname, '../public');
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  }

  // Error handler
  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[Server Error]', err);
    }
    res.status(status).json({
      error: err.message || 'Internal server error',
    });
  });

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[video-stream] Listening on http://0.0.0.0:${config.port}`);
  });

  const shutdown = async () => {
    server.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

bootstrap().catch((err) => {
  console.error('[video-stream] Fatal startup error:', err);
  process.exit(1);
});
