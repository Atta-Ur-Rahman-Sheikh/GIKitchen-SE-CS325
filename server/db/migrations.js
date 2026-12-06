// Schema changes after the original schema.sql, applied in order and recorded in schema_migrations.
// `npm run migrate` (or `npm run migrate:prod`) applies any that are missing, keeping all existing data.
// `npm run seed` builds a fresh database from schema.sql and then runs all of these.
import { INGREDIENTS, SHOPS } from '../../client/src/data/ingredients.js';
import { RECIPES } from '../../client/src/data/recipes.js';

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
  {
    id: '003-more-ingredients',
    async up(c) {
      // A fresh database is filled by the seed right after this, so there is nothing to top up.
      const { rows: [{ n }] } = await c.query('SELECT count(*)::int AS n FROM ingredients');
      if (!n) return;

      // Add common ingredients that aren't there yet. Skips any a student already added under the same name.
      for (const i of INGREDIENTS) {
        const { rowCount } = await c.query(
          `INSERT INTO ingredients (id, name, sprite, category, unit, grams, pack_qty, pack_price, kcal, protein, carbs, fat, always)
           SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13
           WHERE NOT EXISTS (SELECT 1 FROM ingredients WHERE id = $1 OR lower(name) = lower($2))`,
          [i.id, i.name, i.sprite, i.cat, i.unit, i.grams, i.pack.qty, i.pack.price, i.n.kcal, i.n.protein, i.n.carbs, i.n.fat, !!i.always],
        );
        if (!rowCount) continue;
        for (const a of i.at) {
          await c.query(
            `INSERT INTO prices (ingredient_id, shop_id, price, in_stock, confirmed)
             SELECT $1,$2,$3,$4,$5 WHERE EXISTS (SELECT 1 FROM shops WHERE id = $2) ON CONFLICT DO NOTHING`,
            [i.id, a.shop, a.price, a.inStock, a.confirmed],
          );
        }
      }

      // Corrected sample recipes. Only ones nobody has edited since they were first added.
      for (const r of RECIPES) {
        const { rows: have } = await c.query('SELECT id FROM ingredients WHERE id = ANY($1)', [r.ingredients.map((i) => i.id)]);
        if (have.length !== new Set(r.ingredients.map((i) => i.id)).size) continue;
        const { rowCount } = await c.query(
          `UPDATE recipes SET title=$3, description=$4, tags=$5, notes=$6
           WHERE id=$1 AND author_id=$2 AND edited_at IS NULL`,
          [r.id, r.author, r.title, r.desc || '', r.tags, r.notes || ''],
        );
        if (!rowCount) continue;
        await c.query('DELETE FROM recipe_ingredients WHERE recipe_id=$1', [r.id]);
        for (const [pos, i] of r.ingredients.entries()) {
          await c.query('INSERT INTO recipe_ingredients VALUES ($1,$2,$3,$4,$5,$6)', [r.id, pos, i.id, i.qty, i.note || null, !!i.optional]);
        }
        await c.query('DELETE FROM recipe_steps WHERE recipe_id=$1', [r.id]);
        for (const [pos, st] of r.steps.entries()) {
          await c.query('INSERT INTO recipe_steps VALUES ($1,$2,$3,$4,$5,$6)', [r.id, pos, st.text, st.tip || null, st.photo || null, st.sprite || null]);
        }
      }
    },
  },
  {
    id: '004-feedback',
    async up(c) {
      // Bug reports and ideas for the GIKitchen team, from anyone (guests too).
      await c.query(`
        CREATE TABLE IF NOT EXISTS feedback (
          id         SERIAL PRIMARY KEY,
          user_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
          kind       TEXT NOT NULL CHECK (kind IN ('bug', 'idea', 'other')),
          text       TEXT NOT NULL,
          page       TEXT,
          contact    TEXT,
          device     TEXT,
          status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
          note       TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);
      await c.query('CREATE INDEX IF NOT EXISTS feedback_status_idx ON feedback (status, created_at DESC)');
      await c.query('ALTER TABLE feedback ENABLE ROW LEVEL SECURITY');
    },
  },
  {
    id: '005-appliance-recipes',
    async up(c) {
      // Sample recipes for the newer appliances (hot plate, blender, air fryer). A fresh database gets them from the seed.
      const { rows: [{ n }] } = await c.query('SELECT count(*)::int AS n FROM recipes');
      if (!n) return;
      for (const r of RECIPES) {
        const { rowCount: exists } = await c.query('SELECT 1 FROM recipes WHERE id = $1', [r.id]);
        const { rowCount: author } = await c.query('SELECT 1 FROM users WHERE id = $1', [r.author]);
        const { rows: have } = await c.query('SELECT id FROM ingredients WHERE id = ANY($1)', [r.ingredients.map((i) => i.id)]);
        if (exists || !author || have.length !== new Set(r.ingredients.map((i) => i.id)).size) continue;
        await c.query(
          `INSERT INTO recipes (id, author_id, title, description, meal, prep, cook, servings, skill, cleanup, sprite, colour,
             appliances, utensils, tags, notes, status, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'approved',$17)`,
          [r.id, r.author, r.title, r.desc || '', r.meal, r.prep, r.cook, r.servings, r.skill, r.cleanup, r.sprite, r.colour,
            r.appliances, r.utensils || [], r.tags, r.notes || '', r.created],
        );
        for (const [pos, i] of r.ingredients.entries()) {
          await c.query('INSERT INTO recipe_ingredients VALUES ($1,$2,$3,$4,$5,$6)', [r.id, pos, i.id, i.qty, i.note || null, !!i.optional]);
        }
        for (const [pos, st] of r.steps.entries()) {
          await c.query('INSERT INTO recipe_steps VALUES ($1,$2,$3,$4,$5,$6)', [r.id, pos, st.text, st.tip || null, st.photo || null, st.sprite || null]);
        }
      }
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
