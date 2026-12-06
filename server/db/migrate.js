// Brings an existing database up to date without touching its data.
// Usage: npm run migrate   (local)   |   npm run migrate:prod   (uses server/.env.production)
import { closeDb, getPool } from '../src/db.js';
import { config } from '../src/config.js';
import { migrate } from './migrations.js';

/** Makes sure at least one admin exists (admin@giki.edu.pk, password SEED_PASSWORD). */
export async function ensureAdmin(client, { log = () => {} } = {}) {
  const { rowCount } = await client.query("SELECT 1 FROM users WHERE role = 'admin'");
  if (rowCount) return false;
  const { rowCount: exists } = await client.query("SELECT 1 FROM users WHERE email = 'admin@giki.edu.pk'");
  if (exists) {
    await client.query("UPDATE users SET role = 'admin', suspended = FALSE WHERE email = 'admin@giki.edu.pk'");
  } else {
    await client.query(
      `INSERT INTO users (id, email, password_hash, name, handle, hostel, bio, sprite, colour, role)
       VALUES ('admin', 'admin@giki.edu.pk', hash_password($1), 'GIKitchen Admin', 'gikitchen_admin', 'Hostel 1',
               'Runs the kitchen.', 'chefhat', '#ffd35c', 'admin')`,
      [config.seedPassword],
    );
  }
  log('Admin account: admin@giki.edu.pk (password: SEED_PASSWORD)');
  return true;
}

if (process.argv[1]?.endsWith('migrate.js')) {
  const hosted = !/@(localhost|127\.0\.0\.1)[:/]/.test(config.databaseUrl);
  if (hosted && !process.env.SEED_PASSWORD) {
    console.error('Set SEED_PASSWORD (used for the admin account) before migrating a hosted database.');
    process.exit(1);
  }
  const client = await getPool().connect();
  try {
    const ran = await migrate(client, { log: console.log });
    if (!ran.length) console.log('Database is already up to date.');
    await ensureAdmin(client, { log: console.log });
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await closeDb();
  }
}
