// Schema changes after the original schema.sql, applied in order and recorded in schema_migrations.
// `npm run migrate` (or `npm run migrate:prod`) applies any that are missing, keeping all existing data.
// `npm run seed` builds a fresh database from schema.sql and then runs all of these.
import { INGREDIENTS, SHOPS } from '../../client/src/data/ingredients.js';

export const MIGRATIONS = [
  {
    id: '002-catalog-admin',
    async up(c) {
      // Roles: admins manage people, shops and site settings; moderators handle content.
      await c.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`);
      await c.query(`ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('student', 'moderator', 'admin'))`);
      await c.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT FALSE`);

      // Ingredients become fully editable data. Students can add new ones ('new' until a moderator checks them).
      await c.query(`
        ALTER TABLE ingredients
          ADD COLUMN IF NOT EXISTS sprite     TEXT NOT NULL DEFAULT 'pot',
          ADD COLUMN IF NOT EXISTS category   TEXT NOT NULL DEFAULT 'Other',
          ADD COLUMN IF NOT EXISTS unit       TEXT NOT NULL DEFAULT 'pc',
          ADD COLUMN IF NOT EXISTS grams      NUMERIC NOT NULL DEFAULT 1 CHECK (grams > 0),
          ADD COLUMN IF NOT EXISTS pack_qty   NUMERIC NOT NULL DEFAULT 1 CHECK (pack_qty > 0),
          ADD COLUMN IF NOT EXISTS pack_price INTEGER CHECK (pack_price >= 0),
          ADD COLUMN IF NOT EXISTS kcal       NUMERIC CHECK (kcal >= 0),
          ADD COLUMN IF NOT EXISTS protein    NUMERIC CHECK (protein >= 0),
          ADD COLUMN IF NOT EXISTS carbs      NUMERIC CHECK (carbs >= 0),
          ADD COLUMN IF NOT EXISTS fat        NUMERIC CHECK (fat >= 0),
          ADD COLUMN IF NOT EXISTS always     BOOLEAN NOT NULL DEFAULT FALSE,
          ADD COLUMN IF NOT EXISTS status     TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'new')),
          ADD COLUMN IF NOT EXISTS added_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
          ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now()`);
      await c.query(`CREATE UNIQUE INDEX IF NOT EXISTS ingredients_name_idx ON ingredients (lower(name))`);

      await c.query(`
        ALTER TABLE shops
          ADD COLUMN IF NOT EXISTS location TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS hours    TEXT NOT NULL DEFAULT '',
          ADD COLUMN IF NOT EXISTS sprite   TEXT NOT NULL DEFAULT 'shop',
          ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS active   BOOLEAN NOT NULL DEFAULT TRUE`);

      // Fill in details for rows that came from the original sample data.
      for (const i of INGREDIENTS) {
        await c.query(
          `UPDATE ingredients SET sprite=$2, category=$3, unit=$4, grams=$5, pack_qty=$6, pack_price=$7,
             kcal=$8, protein=$9, carbs=$10, fat=$11, always=$12 WHERE id=$1`,
          [i.id, i.sprite, i.cat, i.unit, i.grams, i.pack.qty, i.pack.price, i.n.kcal, i.n.protein, i.n.carbs, i.n.fat, !!i.always],
        );
      }
      for (const [pos, s] of SHOPS.entries()) {
        await c.query('UPDATE shops SET location=$2, hours=$3, sprite=$4, position=$5 WHERE id=$1', [s.id, s.where, s.hours, s.sprite, pos]);
      }

      // Site settings editable from the admin page (weekly challenge, announcement, lists).
      await c.query(`
        CREATE TABLE IF NOT EXISTS settings (
          key        TEXT PRIMARY KEY,
          value      JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_by TEXT REFERENCES users(id) ON DELETE SET NULL
        )`);

      // One review per person per recipe (keep the newest if there were several).
      await c.query(`DELETE FROM reviews a USING reviews b WHERE a.recipe_id = b.recipe_id AND a.user_id = b.user_id AND a.id < b.id`);
      await c.query(`CREATE UNIQUE INDEX IF NOT EXISTS reviews_one_per_user ON reviews (recipe_id, user_id)`);
      await c.query(`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ`);

      // Analytics: visits per day (everyone) and which signed-in people were active each day.
      await c.query(`CREATE TABLE IF NOT EXISTS daily_visits (day DATE PRIMARY KEY, visits INTEGER NOT NULL DEFAULT 0)`);
      await c.query(`
        CREATE TABLE IF NOT EXISTS user_activity (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          day     DATE NOT NULL,
          PRIMARY KEY (user_id, day)
        )`);

      for (const t of ['settings', 'daily_visits', 'user_activity']) await c.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
    },
  },
];

/** Applies every migration not yet recorded. Returns the ids it ran. */
export async function migrate(client, { log = () => {} } = {}) {
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  await client.query('ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY');
  const { rows } = await client.query('SELECT id FROM schema_migrations');
  const done = new Set(rows.map((r) => r.id));
  const ran = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await client.query('BEGIN');
    try {
      await m.up(client);
      await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [m.id]);
      await client.query('COMMIT');
      log(`Applied migration ${m.id}`);
      ran.push(m.id);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw new Error(`Migration ${m.id} failed: ${err.message}`);
    }
  }
  return ran;
}
