// Node entry point (local development, or any Node host).
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { config } from './config.js';
import { query } from './db.js';
import { uploadDir } from './images.js';
import { deliverPush } from './push.js';

const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
const app = createApp({ serveFiles: { uploads: await uploadDir(), dist: existsSync(dist) ? dist : null } });

query('SELECT 1')
  .then(() => console.log('Connected to PostgreSQL.'))
  .catch((err) => console.warn(`Can't reach the database yet (${err.code || err.message}). Start it with: npm run db`));

app.listen(config.port, () => console.log(`GIKitchen API on http://localhost:${config.port}`));
setInterval(() => deliverPush().catch(() => console.warn('Push delivery unavailable. Check database migrations.')), 60000).unref();
