import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { optionalAuth } from './auth.js';
import { clientKey, config, isWorker } from './config.js';
import { query, requestDb } from './db.js';
import { errorHandler, notFound } from './errors.js';
import adminRoutes from './routes/admin.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import bootstrapRoutes from './routes/bootstrap.js';
import meRoutes from './routes/me.js';
import { pushRoutes } from './push.js';
import recipeRoutes from './routes/recipes.js';
import reportRoutes from './routes/reports.js';
import userRoutes from './routes/users.js';
import feedbackRoutes from './routes/feedback.js';
import { sendPhoto } from './images.js';

/**
 * The API. `serveFiles` adds /uploads and the built front end, for running on Node.
 * On Cloudflare the front end is served as static assets and photos live in Supabase Storage.
 */
export function createApp({ serveFiles = null } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(express.json({ limit: '12mb' }));
  if (isWorker) app.use(requestDb);

  if (serveFiles?.uploads) app.use('/uploads', express.static(serveFiles.uploads, { maxAge: '30d', immutable: true, fallthrough: false }));

  const api = express.Router();
  // Photos come through our own address so phones never need to reach Supabase directly.
  api.get('/photos/:name', async (req, res, next) => { try { await sendPhoto(req.params.name, res); } catch (err) { next(err); } });
  // (Before the rate limit: a campus shares one public IP, and a page can show many photos.)
  api.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  api.use(rateLimit({
    windowMs: 60 * 1000, limit: 600, skip: () => config.isTest, standardHeaders: true, legacyHeaders: false,
    keyGenerator: clientKey, validate: false,
  }));
  api.get('/health', async (req, res) => {
    try {
      await query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false, error: 'Database unavailable.' });
    }
  });
  api.use(optionalAuth);
  api.use('/auth', authRoutes);
  api.use('/bootstrap', bootstrapRoutes);
  api.use('/catalog', catalogRoutes);
  api.use('/admin', adminRoutes);
  api.use('/me/push', pushRoutes);
  api.use('/me', meRoutes);
  api.use('/recipes', recipeRoutes);
  api.use('/reports', reportRoutes);
  api.use('/feedback', feedbackRoutes);
  api.use('/users', userRoutes);
  api.use((req, res, next) => next(notFound('No such API endpoint.')));
  app.use('/api', api);

  // Production on Node: serve the built front end from the same origin.
  if (serveFiles?.dist) app.use(express.static(serveFiles.dist));

  app.use(errorHandler);
  return app;
}
