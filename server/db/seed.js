// Rebuilds the database from schema.sql and loads the sample data.
// Usage: npm run seed   (dev DB)   |   NODE_ENV=test npm run seed   (test DB)
import { readFile } from 'node:fs/promises';
import { closeDb, getPool } from '../src/db.js';
import { ensureBucket } from '../src/images.js';
import { ensureAdmin } from './migrate.js';
import { migrate } from './migrations.js';
import { config } from '../src/config.js';
import { INGREDIENTS, SHOPS } from '../src/shared.js';
import { USERS } from '../../client/src/data/meta.js';
import { RECIPES, SEED_REVIEWS, SEED_QUESTIONS } from '../../client/src/data/recipes.js';

const STARTER_PANTRY = ['egg', 'noodles', 'bread', 'tea', 'milk', 'sugar', 'salt'];

export async function seed({ quiet = false } = {}) {
  const log = quiet ? () => {} : console.log;
  // A hosted database gets real accounts (including a moderator), so never with the public default password.
  if (!/@(localhost|127\.0\.0\.1)[:/]/.test(config.databaseUrl) && !process.env.SEED_PASSWORD) {
    throw new Error('Set SEED_PASSWORD in server/.env before seeding a hosted database.');
  }
  const client = await getPool().connect();
  try {
    await client.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
    await migrate(client);
    await client.query('BEGIN');
    const { rows: [{ hash }] } = await client.query('SELECT hash_password($1) AS hash', [config.seedPassword]);

    // People: the sample cooks, a demo student and a moderator.
    const people = [
      ...Object.values(USERS).filter((u) => u.id !== 'me').map((u) => ({ ...u, email: `${u.id}@giki.edu.pk`, role: 'student' })),
      { id: 'demo', name: 'Demo Student', handle: 'demo', email: 'demo@giki.edu.pk', sprite: 'chefhat', colour: '#ffd35c', hostel: 'Hostel 7', bio: 'Learning to cook one kettle meal at a time.', role: 'student' },
      { id: 'mod', name: 'GIKitchen Mod', handle: 'kitchen_mod', email: 'mod@giki.edu.pk', sprite: 'chefhat', colour: '#bfe3b4', hostel: 'Hostel 1', bio: 'Keeps the recipes tidy.', role: 'moderator' },
    ];
    for (const u of people) {
      await client.query(
        `INSERT INTO users (id, email, password_hash, name, handle, hostel, bio, sprite, colour, role)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [u.id, u.email, hash, u.name, u.handle, u.hostel, u.bio, u.sprite, u.colour, u.role],
      );
    }

    await ensureAdmin(client);
    for (const i of INGREDIENTS) {
      await client.query(
        `INSERT INTO ingredients (id, name, sprite, category, unit, grams, pack_qty, pack_price, kcal, protein, carbs, fat, always)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [i.id, i.name, i.sprite, i.cat, i.unit, i.grams, i.pack.qty, i.pack.price, i.n.kcal, i.n.protein, i.n.carbs, i.n.fat, !!i.always],
      );
    }
    for (const [pos, s] of SHOPS.entries()) {
      await client.query('INSERT INTO shops (id, name, location, hours, sprite, position) VALUES ($1,$2,$3,$4,$5,$6)',
        [s.id, s.name, s.where, s.hours, s.sprite, pos]);
    }
    for (const i of INGREDIENTS) {
      for (const a of i.at) {
        await client.query('INSERT INTO prices (ingredient_id, shop_id, price, in_stock, confirmed) VALUES ($1,$2,$3,$4,$5)',
          [i.id, a.shop, a.price, a.inStock, a.confirmed]);
      }
    }

    for (const r of RECIPES) {
      await client.query(
        `INSERT INTO recipes (id, author_id, title, description, meal, prep, cook, servings, skill, cleanup, sprite, colour,
           appliances, utensils, tags, notes, status, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'approved',$17)`,
        [r.id, r.author, r.title, r.desc || '', r.meal, r.prep, r.cook, r.servings, r.skill, r.cleanup, r.sprite, r.colour,
          r.appliances, r.utensils || [], r.tags, r.notes || '', r.created],
      );
      for (const [pos, i] of r.ingredients.entries()) {
        await client.query('INSERT INTO recipe_ingredients VALUES ($1,$2,$3,$4,$5,$6)', [r.id, pos, i.id, i.qty, i.note || null, !!i.optional]);
      }
      for (const [pos, s] of r.steps.entries()) {
        await client.query('INSERT INTO recipe_steps VALUES ($1,$2,$3,$4,$5,$6)', [r.id, pos, s.text, s.tip || null, s.photo || null, s.sprite || null]);
      }
    }

    for (const rv of SEED_REVIEWS) {
      await client.query('INSERT INTO reviews (recipe_id, user_id, stars, text, made_it, photo, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [rv.recipe, rv.user, rv.stars, rv.text, rv.madeIt, rv.photo, rv.date]);
      if (rv.madeIt) await client.query('INSERT INTO made_it VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [rv.user, rv.recipe, rv.date]);
    }
    for (const q of SEED_QUESTIONS) {
      const { rows: [row] } = await client.query('INSERT INTO questions (recipe_id, user_id, text, created_at) VALUES ($1,$2,$3,$4) RETURNING id',
        [q.recipe, q.user, q.text, q.date]);
      for (const a of q.answers) {
        await client.query('INSERT INTO answers (question_id, user_id, text, created_at) VALUES ($1,$2,$3,$4)', [row.id, a.user, a.text, a.date]);
      }
    }

    // Give the demo student a starter kitchen.
    for (const id of STARTER_PANTRY) await client.query('INSERT INTO pantry VALUES ($1,$2)', ['demo', id]);
    await client.query("INSERT INTO user_appliances VALUES ('demo','kettle')");
    await client.query("INSERT INTO favourites VALUES ('demo','rice-cooker-pulao')");

    await client.query('COMMIT');
    log(`Seeded ${people.length + 1} users, ${RECIPES.length} recipes, ${SEED_REVIEWS.length} reviews, ${INGREDIENTS.length} ingredients.`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Run directly: `node db/seed.js`
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('seed.js')) {
  seed()
    .then(async () => { if (await ensureBucket()) console.log(`Photo bucket "${config.photoBucket}" is ready in Supabase Storage.`); })
    .then(() => closeDb())
    .catch((err) => {
      console.error('Seeding failed:', err.message);
      if (err.code === 'ECONNREFUSED') console.error('Is the database running? Try: npm run db');
      process.exit(1);
    });
}
