import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

const app = createApp();

pool.query('SELECT 1')
  .then(() => console.log('Connected to PostgreSQL.'))
  .catch((err) => console.warn(`Can't reach the database yet (${err.code || err.message}). Start it with: npm run db`));

app.listen(config.port, () => console.log(`GIKitchen API on http://localhost:${config.port}`));
