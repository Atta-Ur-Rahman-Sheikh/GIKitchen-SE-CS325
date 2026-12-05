// Settings with safe local defaults, so `npm run dev` works with no .env file.
const isTest = process.env.NODE_ENV === 'test';

export const config = {
  // API_PORT for local dev (PORT is often set for the front end); PORT is honoured in production hosting.
  port: Number(process.env.API_PORT) || (process.env.NODE_ENV === 'production' && Number(process.env.PORT)) || 4000,
  databaseUrl: isTest
    ? process.env.TEST_DATABASE_URL || 'postgres://gikitchen:gikitchen@localhost:5433/gikitchen_test'
    : process.env.DATABASE_URL || 'postgres://gikitchen:gikitchen@localhost:5433/gikitchen',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiry: '7d',
  seedPassword: process.env.SEED_PASSWORD || 'gikitchen123',
  production: process.env.NODE_ENV === 'production',
  isTest,
};

if (config.production && config.jwtSecret === 'dev-only-secret-change-me') {
  throw new Error('Set JWT_SECRET before running in production.');
}
