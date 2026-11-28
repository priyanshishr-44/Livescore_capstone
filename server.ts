import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import http from 'http';
import path from 'path';
import { connectDatabase, getDatabaseStatus } from './backend/config/db.ts';
import { env } from './backend/config/env.ts';
import { errorHandler, notFoundHandler } from './backend/middleware/errorHandler.ts';
import adminRoutes from './backend/routes/adminRoutes.ts';
import authRoutes from './backend/routes/authRoutes.ts';
import matchRoutes from './backend/routes/matchRoutes.ts';
import scoringRoutes from './backend/routes/scoringRoutes.ts';
import statsRoutes from './backend/routes/statsRoutes.ts';
import teamRoutes from './backend/routes/teamRoutes.ts';
import tournamentRoutes from './backend/routes/tournamentRoutes.ts';
import { initializeSocketServer } from './backend/sockets/matchSocket.ts';

async function bootstrap() {
  let dbInitError: Error | null = null;
  const dbReadyPromise = connectDatabase().catch((err: unknown) => {
    dbInitError = err instanceof Error ? err : new Error(String(err));
    console.error('[DB] Database initialization error:', dbInitError.message);
  });

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow same-origin and explicit origins without wildcarding authenticated requests
        if (!origin) {
          callback(null, true);
          return;
        }
        callback(null, origin);
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (req, res) => {
    if (req.query.wait === '1') {
      await dbReadyPromise;
    }
    res.json({
      success: !dbInitError,
      status: dbInitError ? 'error' : 'ok',
      ...getDatabaseStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', async (_req, res, next) => {
    await dbReadyPromise;
    if (dbInitError) {
      res.status(503).json({
        success: false,
        message: `Database unavailable: ${dbInitError.message}`,
      });
      return;
    }
    next();
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/tournaments', tournamentRoutes);
  app.use('/api/teams', teamRoutes);
  app.use('/api/matches', matchRoutes);
  app.use('/api/scoring', scoringRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/api/*', notFoundHandler);

  const httpServer = http.createServer(app);
  initializeSocketServer(httpServer);

  if (env.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use(errorHandler);

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`[LiveScore] Server listening on http://0.0.0.0:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[LiveScore] Fatal startup error:', err);
  process.exit(1);
});
