// Admin page data: analytics for moderators and admins; people management for admins.
import badges from './badges.js';
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { requireAdmin, requireModerator } from '../auth.js';
import { query } from '../db.js';
import { ah, badRequest, HttpError, notFound } from '../errors.js';
import { photoUrl, removeImages } from '../images.js';
import { userAdminSchema } from '../validate.js';
import { photosOf } from './auth.js';

const router = Router();
router.use(requireModerator);
router.use('/badges', requireAdmin, badges);

const rows = async (sql, params) => (await query(sql, params)).rows;

/** Everything the Overview tab shows, in one round of parallel queries. */
router.get('/stats', ah(async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 7), 180);
  const series = (table, col, where = 'TRUE') => rows(
    `SELECT d::date AS day, count(t.*)::int AS n
       FROM generate_series(campus_today() - ($1::int - 1), campus_today(), interval '1 day') d
       LEFT JOIN ${table} t ON (t.${col})::date = d::date AND ${where}
      GROUP BY d ORDER BY d`, [days],
  );

  const [
    totals, visits, active, signups, submitted, reviewed,
    topRecipes, topIngredients, appliances, hostels, contributors, stalePrices, newIngredients, ratings,
  ] = await Promise.all([
    rows(`SELECT
      (SELECT count(*) FROM users)::int AS users,
      (SELECT count(*) FROM users WHERE role IN ('moderator','admin'))::int AS staff,
      (SELECT count(*) FROM users WHERE suspended)::int AS suspended,
      (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days')::int AS "newUsers7",
      (SELECT count(DISTINCT user_id) FROM user_activity WHERE day > campus_today() - 7)::int AS "active7",
      (SELECT count(DISTINCT user_id) FROM user_activity WHERE day > campus_today() - 30)::int AS "active30",
      (SELECT coalesce(sum(visits), 0) FROM daily_visits WHERE day > campus_today() - 7)::int AS "visits7",
      (SELECT count(*) FROM recipes WHERE status = 'approved')::int AS published,
      (SELECT count(*) FROM recipes WHERE status = 'pending')::int AS pending,
      (SELECT count(*) FROM recipes WHERE status = 'rejected')::int AS rejected,
      (SELECT count(*) FROM reviews)::int AS reviews,
      (SELECT round(avg(stars)::numeric, 2) FROM reviews)::float AS "avgStars",
      (SELECT count(*) FROM made_it)::int AS cooked,
      (SELECT count(*) FROM favourites)::int AS favourites,
      (SELECT count(*) FROM questions)::int AS questions,
      (SELECT count(*) FROM questions q WHERE NOT EXISTS (SELECT 1 FROM answers a WHERE a.question_id = q.id))::int AS unanswered,
      (SELECT count(*) FROM ingredients)::int AS ingredients,
      (SELECT count(*) FROM ingredients WHERE status = 'new')::int AS "newIngredients",
      (SELECT count(*) FROM shops)::int AS shops,
      (SELECT count(*) FROM prices)::int AS prices,
      (SELECT count(*) FROM prices WHERE confirmed < campus_today() - 30)::int AS "stalePrices",
      (SELECT count(*) FROM reports WHERE status = 'open')::int AS "openReports",
      (SELECT count(*) FROM feedback WHERE status = 'open')::int AS "openFeedback"`),
    rows(`SELECT d::date AS day, coalesce(v.visits, 0)::int AS n
            FROM generate_series(campus_today() - ($1::int - 1), campus_today(), interval '1 day') d
            LEFT JOIN daily_visits v ON v.day = d::date ORDER BY d`, [days]),
    rows(`SELECT d::date AS day, count(a.user_id)::int AS n
            FROM generate_series(campus_today() - ($1::int - 1), campus_today(), interval '1 day') d
            LEFT JOIN user_activity a ON a.day = d::date GROUP BY d ORDER BY d`, [days]),
    series('users', 'created_at'),
    series('recipes', 'created_at'),
    series('reviews', 'created_at'),
    rows(`SELECT r.id, r.title, r.sprite, r.colour,
            (SELECT count(*) FROM favourites f WHERE f.recipe_id = r.id)::int AS favourites,
            (SELECT count(*) FROM made_it m WHERE m.recipe_id = r.id)::int AS cooked,
            (SELECT count(*) FROM reviews v WHERE v.recipe_id = r.id)::int AS reviews,
            (SELECT round(avg(stars)::numeric, 1) FROM reviews v WHERE v.recipe_id = r.id)::float AS stars
            FROM recipes r WHERE r.status = 'approved'
           ORDER BY cooked DESC, favourites DESC, reviews DESC, r.title LIMIT 8`),
    rows(`SELECT i.id, i.name, i.sprite, count(DISTINCT ri.recipe_id)::int AS recipes,
            (SELECT count(*) FROM pantry p WHERE p.ingredient_id = i.id)::int AS pantries
            FROM ingredients i LEFT JOIN recipe_ingredients ri ON ri.ingredient_id = i.id
           GROUP BY i.id ORDER BY recipes DESC, pantries DESC, i.name LIMIT 10`),
    rows('SELECT appliance_id AS id, count(*)::int AS n FROM user_appliances GROUP BY appliance_id ORDER BY n DESC'),
    rows(`SELECT coalesce(hostel, 'Not set') AS name, count(*)::int AS n FROM users GROUP BY 1 ORDER BY n DESC, name`),
    rows(`SELECT u.id, u.name, u.handle, u.sprite, u.colour,
            (SELECT count(*) FROM recipes r WHERE r.author_id = u.id AND r.status = 'approved')::int AS recipes,
            (SELECT count(*) FROM reviews v WHERE v.user_id = u.id)::int AS reviews,
            (SELECT count(*) FROM answers a WHERE a.user_id = u.id)::int AS answers,
            (SELECT count(*) FROM ingredients i WHERE i.added_by = u.id)::int AS ingredients
            FROM users u WHERE NOT u.suspended ORDER BY (3 * (SELECT count(*) FROM recipes r WHERE r.author_id = u.id AND r.status = 'approved')
              + (SELECT count(*) FROM reviews v WHERE v.user_id = u.id) + (SELECT count(*) FROM answers a WHERE a.user_id = u.id)
              + (SELECT count(*) FROM ingredients i WHERE i.added_by = u.id)) DESC, u.name LIMIT 6`),
    rows(`SELECT p.ingredient_id AS ingredient, p.shop_id AS shop, p.price, p.confirmed, (campus_today() - p.confirmed)::int AS age
            FROM prices p WHERE p.confirmed < campus_today() - 30 ORDER BY p.confirmed LIMIT 50`),
    rows(`SELECT i.id, i.name, i.added_by AS "addedBy", i.created_at AS created,
            (SELECT count(DISTINCT recipe_id) FROM recipe_ingredients ri WHERE ri.ingredient_id = i.id)::int AS recipes
            FROM ingredients i WHERE i.status = 'new' ORDER BY i.created_at DESC`),
    rows('SELECT stars, count(*)::int AS n FROM reviews GROUP BY stars ORDER BY stars'),
  ]);

  res.json({
    days, totals: totals[0], visits, active, signups, submitted, reviewed,
    topRecipes, topIngredients, appliances, hostels, contributors, stalePrices, newIngredients, ratings,
  });
}));

/** Every recipe with its numbers, for the Recipes tab (bootstrap only sends published + pending). */
router.get('/recipes', ah(async (req, res) => {
  res.json({
    recipes: await rows(`SELECT r.id, r.title, r.sprite, r.colour, r.cover, r.author_id AS author, r.status, r.reason, r.meal,
        r.created_at AS created, r.edited_at AS edited,
        (SELECT count(*) FROM reviews v WHERE v.recipe_id = r.id)::int AS reviews,
        (SELECT round(avg(stars)::numeric, 1) FROM reviews v WHERE v.recipe_id = r.id)::float AS stars,
        (SELECT count(*) FROM favourites f WHERE f.recipe_id = r.id)::int AS favourites,
        (SELECT count(*) FROM made_it m WHERE m.recipe_id = r.id)::int AS cooked
      FROM recipes r ORDER BY r.created_at DESC, r.title`).then((list) => list.map((r) => ({ ...r, cover: photoUrl(r.cover) }))),
  });
}));

// --- People (admins) ---

router.get('/users', requireAdmin, ah(async (req, res) => {
  res.json({
    users: await rows(`SELECT u.id, u.name, u.handle, u.email, u.hostel, u.sprite, u.colour, u.role, u.suspended, u.created_at AS joined,
        (SELECT max(day) FROM user_activity a WHERE a.user_id = u.id) AS "lastActive",
        (SELECT count(*) FROM recipes r WHERE r.author_id = u.id)::int AS recipes,
        (SELECT count(*) FROM reviews v WHERE v.user_id = u.id)::int AS reviews,
        (SELECT count(*) FROM ingredients i WHERE i.added_by = u.id)::int AS ingredients
      FROM users u ORDER BY u.created_at DESC`),
  });
}));

async function getUser(id) {
  const { rows: [u] } = await query('SELECT id, name, role FROM users WHERE id = $1', [id]);
  if (!u) throw notFound('That account no longer exists.');
  return u;
}

async function assertNotLastAdmin(user) {
  if (user.role !== 'admin') return;
  const { rows: [{ n }] } = await query("SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND NOT suspended");
  if (n <= 1) throw badRequest('GIKitchen needs at least one admin. Make someone else an admin first.');
}

router.patch('/users/:id', requireAdmin, ah(async (req, res) => {
  const body = userAdminSchema.parse(req.body);
  const u = await getUser(req.params.id);
  if (u.id === req.user.id) throw badRequest("You can't change your own role or suspend yourself.");
  if ((body.role && body.role !== 'admin') || body.suspended) await assertNotLastAdmin(u);
  const entries = Object.entries(body).filter(([, v]) => v !== undefined);
  if (entries.length) {
    await query(`UPDATE users SET ${entries.map(([k], i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [u.id, ...entries.map(([, v]) => v)]);
  }
  res.json({ ok: true });
}));

// No email service yet, so an admin can set a temporary password and pass it on in person.
router.post('/users/:id/password', requireAdmin, ah(async (req, res) => {
  const u = await getUser(req.params.id);
  const temp = `${randomBytes(4).toString('hex')}-${randomBytes(4).toString('hex')}`;
  await query('UPDATE users SET password_hash = hash_password($2) WHERE id = $1', [u.id, temp]);
  res.json({ password: temp });
}));

router.delete('/users/:id', requireAdmin, ah(async (req, res) => {
  const u = await getUser(req.params.id);
  if (u.id === req.user.id) throw new HttpError(400, 'Delete your own account from your profile instead.');
  await assertNotLastAdmin(u);
  const photos = await photosOf(u.id);
  await query('DELETE FROM users WHERE id = $1', [u.id]);
  await removeImages(photos);
  res.json({ ok: true });
}));

export default router;
