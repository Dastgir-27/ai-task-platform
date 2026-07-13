import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env';
import { mongoReady } from './db/mongo';
import { redisReady } from './db/redis';
import { apiLimiter } from './middleware/rateLimit';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authRoutes } from './routes/auth.routes';
import { taskRoutes } from './routes/task.routes';

export function createApp(): express.Express {
  const app = express();

  // Rate limiting keys off the client IP, which sits behind nginx/ingress.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));

  // Liveness: process is up. Readiness: dependencies are reachable.
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get('/readyz', async (_req, res) => {
    const ready = mongoReady() && (await redisReady());
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not ready' });
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/tasks', taskRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
