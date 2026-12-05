import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { optionalAuth } from './auth.js';
import { config } from './config.js';
import { pool } from './db.js';
import { errorHandler, notFound } from './errors.js';
import { UPLOAD_DIR } from './images.js';
import authRoutes from './routes/auth.js';
import bootstrapRoutes from './routes/bootstrap.js';
import meRoutes from './routes/me.js';
import recipeRoutes from './routes/recipes.js';
import reportRoutes from './routes/reports.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(express.json({ limit: '12mb' }));

  app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true, fallthrough: false }));

  const api = express.Router();
  api.use(rateLimit({ windowMs: 60 * 1000, limit: 600, skip: () => config.isTest, standardHeaders: true, legacyHeaders: false }));
  api.get('/health', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: 'Database unavailable.' });
    }
  });
  api.use(optionalAuth);
  api.use('/auth', authRoutes);
  api.use('/bootstrap', bootstrapRoutes);
  api.use('/me', meRoutes);
  api.use('/recipes', recipeRoutes);
  api.use('/reports', reportRoutes);
  api.use((req, res, next) => next(notFound('No such API endpoint.')));
  app.use('/api', api);

  // In production, serve the built front end from the same origin.
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  if (existsSync(dist)) app.use(express.static(dist));

  app.use(errorHandler);
  return app;
}
