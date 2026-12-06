// Settings with safe local defaults, so `npm run dev` works with no .env file.
// On Cloudflare, vars and secrets from wrangler appear in process.env too (nodejs_compat).
const env = process.env;
const isTest = env.NODE_ENV === 'test';

export const isWorker = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

export const config = {
  // API_PORT for local dev (PORT is often set for the front end); PORT is honoured in production hosting.
  port: Number(env.API_PORT) || (env.NODE_ENV === 'production' && Number(env.PORT)) || 4000,
  databaseUrl: isTest
    ? env.TEST_DATABASE_URL || 'postgres://gikitchen:gikitchen@localhost:5433/gikitchen_test'
    : env.DATABASE_URL || 'postgres://gikitchen:gikitchen@localhost:5433/gikitchen',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiry: '7d',
  seedPassword: env.SEED_PASSWORD || 'gikitchen123',
  // Photo storage: Supabase Storage when configured, otherwise files in server/uploads.
  supabaseUrl: isTest ? '' : (env.SUPABASE_URL || '').replace(/\/+$/, ''),
  supabaseKey: env.SUPABASE_SECRET_KEY || '',
  photoBucket: env.PHOTO_BUCKET || 'photos',
  production: env.NODE_ENV === 'production',
  isTest,
};

if (config.production && config.jwtSecret === 'dev-only-secret-change-me') {
  throw new Error('Set JWT_SECRET before running in production.');
}

/** Rate-limit key: the visitor's IP (Cloudflare passes it in a header). */
export const clientKey = (req) => req.headers['cf-connecting-ip'] || req.ip || req.socket?.remoteAddress || 'unknown';
