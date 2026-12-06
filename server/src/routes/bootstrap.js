// One call that gives the app everything it needs to render (the data set is campus-sized).
import { Router } from 'express';
import { isStaff, PUBLIC_USER } from '../auth.js';
import { loadCatalog } from '../catalog.js';
import { query } from '../db.js';
import { ah } from '../errors.js';
import { loadRecipes, reviewOut } from '../serialize.js';

const router = Router();

router.get('/', ah(async (req, res) => {
  const me = req.user;
  const isMod = isStaff(me);
  // Analytics: one visit per page load, and who was active today. Never blocks the response.
  const track = Promise.all([
    query('INSERT INTO daily_visits (day, visits) VALUES (campus_today(), 1) ON CONFLICT (day) DO UPDATE SET visits = daily_visits.visits + 1'),
    me && query('INSERT INTO user_activity (user_id, day) VALUES ($1, campus_today()) ON CONFLICT DO NOTHING', [me.id]),
  ]).catch(() => {});
  const recipes = await loadRecipes(
    `r.status = 'approved' OR r.author_id = $1 OR ($2 AND r.status = 'pending')`,
    [me?.id || '', isMod],
    { withReason: (r) => isMod || r.author_id === me?.id },
  );
  const ids = recipes.map((r) => r.id);

  const [users, reviews, questions, answers, catalog] = await Promise.all([
    query(`SELECT ${PUBLIC_USER} FROM users`),
    query('SELECT * FROM reviews WHERE recipe_id = ANY($1) ORDER BY created_at DESC, id DESC', [ids]),
    query('SELECT * FROM questions WHERE recipe_id = ANY($1) ORDER BY created_at DESC, id DESC', [ids]),
    query('SELECT a.* FROM answers a JOIN questions q ON q.id = a.question_id WHERE q.recipe_id = ANY($1) ORDER BY a.id', [ids]),
    loadCatalog(),
  ]);

  const answersBy = answers.rows.reduce((m, a) => ((m[a.question_id] ||= []).push({ id: a.id, user: a.user_id, text: a.text, date: a.created_at }), m), {});
  const out = {
    me: me || null,
    users: Object.fromEntries(users.rows.map((u) => [u.id, u])),
    recipes,
    reviews: reviews.rows.map(reviewOut),
    questions: questions.rows.map((q) => ({ id: q.id, recipe: q.recipe_id, user: q.user_id, text: q.text, date: q.created_at, answers: answersBy[q.id] || [] })),
    catalog,
  };

  if (me) {
    const [pantry, appliances, favs, notes, made, reports] = await Promise.all([
      query('SELECT ingredient_id FROM pantry WHERE user_id = $1', [me.id]),
      query('SELECT appliance_id FROM user_appliances WHERE user_id = $1', [me.id]),
      query('SELECT recipe_id FROM favourites WHERE user_id = $1', [me.id]),
      query('SELECT recipe_id, text FROM notes WHERE user_id = $1', [me.id]),
      query('SELECT recipe_id FROM made_it WHERE user_id = $1 ORDER BY created_at', [me.id]),
      query('SELECT count(*)::int AS n FROM reports WHERE user_id = $1', [me.id]),
    ]);
    out.mine = {
      pantry: pantry.rows.map((r) => r.ingredient_id),
      appliances: appliances.rows.map((r) => r.appliance_id),
      favourites: favs.rows.map((r) => r.recipe_id),
      notes: Object.fromEntries(notes.rows.map((r) => [r.recipe_id, r.text])),
      madeIt: made.rows.map((r) => r.recipe_id),
      reportCount: reports.rows[0].n,
    };
  }

  if (isMod) {
    const { rows } = await query(
      `SELECT rp.id, rp.kind, rp.recipe_id, rp.ingredient_id, rp.shop_id, rp.price, rp.in_stock, rp.text, rp.status, rp.created_at,
              rp.user_id, r.title AS recipe_title
         FROM reports rp LEFT JOIN recipes r ON r.id = rp.recipe_id
        ORDER BY (rp.status = 'open') DESC, rp.created_at DESC, rp.id DESC LIMIT 200`,
    );
    out.reports = rows.map((r) => ({
      id: r.id, kind: r.kind, target: r.recipe_id || r.ingredient_id, recipeTitle: r.recipe_title, shop: r.shop_id,
      price: r.price, inStock: r.in_stock, text: r.text, status: r.status, date: r.created_at, user: r.user_id,
    }));
    out.openFeedback = (await query("SELECT count(*)::int AS n FROM feedback WHERE status = 'open'")).rows[0].n;
  }

  await track;
  res.json(out);
}));

export default router;
