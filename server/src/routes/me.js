// The signed-in user's own kitchen: pantry, appliances, favourites and private notes.
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth.js';
import { query, tx } from '../db.js';
import { ah, notFound } from '../errors.js';
import { appliancesSchema, noteSchema, pantrySchema } from '../validate.js';

const router = Router();
router.use(requireAuth);

export function inboxQuery() {
  const activity = ['questions', 'reviews'].map((table) => `
    SELECT '${table}' AS kind, a.id, a.text, a.owner_read AS read, a.notified_at,
           r.id AS recipe, r.title, u.name, NULL::int AS likes
      FROM ${table} a JOIN recipes r ON r.id = a.recipe_id JOIN users u ON u.id = a.user_id
     WHERE r.author_id = $1 AND a.user_id <> $1 AND a.notified_at IS NOT NULL`);
  activity.push(`SELECT 'answers', a.id, a.text, a.owner_read, a.notified_at, r.id, r.title, u.name, NULL::int
    FROM answers a JOIN questions q ON q.id = a.question_id JOIN recipes r ON r.id = q.recipe_id
    JOIN users u ON u.id = a.user_id WHERE q.user_id = $1 AND a.user_id <> $1 AND a.notified_at IS NOT NULL`,
    `SELECT 'updates', id, text, owner_read, notified_at, recipe, title, '', NULL::int FROM community_updates WHERE recipient = $1`);
  activity.push(`SELECT 'badges', a.id, b.description, a.owner_read, a.notified_at, NULL, b.name, '', NULL::int
    FROM badge_awards a JOIN badges b ON b.id=a.badge_id WHERE a.recipient=$1 AND b.active`);
  activity.push(`SELECT 'replies', a.id, a.text, a.owner_read, a.notified_at, r.id, r.title, u.name, NULL::int
    FROM review_replies a JOIN reviews v ON v.id = a.review_id JOIN recipes r ON r.id = v.recipe_id
    JOIN users u ON u.id = a.user_id WHERE v.user_id = $1 AND a.user_id <> $1 AND r.status = 'approved'`);
  for (const kind of ['question', 'review']) {
    activity.push(`SELECT '${kind}Likes', p.id, p.text, bool_and(l.owner_read), max(l.notified_at),
        r.id, r.title, (array_agg(u.name ORDER BY l.notified_at DESC, u.id))[1], count(*)::int
      FROM ${kind}s p JOIN ${kind}_likes l ON l.post_id = p.id AND l.active
      JOIN users u ON u.id = l.user_id JOIN recipes r ON r.id = p.recipe_id
      WHERE p.user_id = $1 AND r.status = 'approved' GROUP BY p.id, r.id`);
  }
  return activity.join(' UNION ALL ');
}

const inbox = inboxQuery();
router.get('/notifications', ah(async (req, res) => {
  const { rows } = await query(inbox + ' ORDER BY notified_at DESC, kind, id DESC', [req.user.id]);
  res.json(rows);
}));

// Reuse the inbox's recipient and visibility rules. One statement gives every
// update the same snapshot, including all active likes in a grouped alert.
const sources = [
  ['questions', 'questions'], ['reviews', 'reviews'], ['answers', 'answers'],
  ['replies', 'review_replies'], ['badges', 'badge_awards'], ['updates', 'community_updates'],
  ['questionLikes', 'question_likes', 'post_id'], ['reviewLikes', 'review_likes', 'post_id'],
];
const readAll = sources.map(([kind, table, key = 'id']) => `
  read_${table} AS (
    UPDATE ${table} a SET owner_read = true FROM unread u
    WHERE u.kind = '${kind}' AND a.${key} = u.id AND NOT a.owner_read
      ${key === 'post_id' ? 'AND a.active' : ''}
  )`);

router.put('/notifications/read-all', ah(async (req, res) => {
  const through = z.string().datetime().optional().parse(req.body?.through);
  // pg serializes timestamps as JS dates, so compare at millisecond precision.
  await query(`WITH unread AS (
    SELECT kind, id FROM (${inbox}) activity
    WHERE NOT read AND ($2::timestamptz IS NULL OR date_trunc('milliseconds', notified_at) <= $2)
  ), ${readAll.join(', ')} SELECT 1`, [req.user.id, through]);
  res.json({ ok: true });
}));

router.put('/notifications/:kind/:id', ah(async (req, res) => {
  const { kind, id } = req.params;
  if (!sources.some(([name]) => name === kind) || !/^[0-9]{1,10}$/.test(id)) throw notFound('Notification unavailable.');
  if (kind.endsWith('Likes')) {
    const post = kind === 'reviewLikes' ? 'review' : 'question';
    const result = await query(`UPDATE ${post}_likes l SET owner_read = true FROM ${post}s p
      WHERE p.id = $1::bigint AND l.post_id = p.id AND p.user_id = $2 AND l.active`, [id, req.user.id]);
    if (!result.rowCount) throw notFound('Notification unavailable.');
    return res.json({ ok: true });
  }
  const statement = kind === 'updates' ? 'UPDATE community_updates SET owner_read=true WHERE id=$1::bigint AND recipient=$2'
    : kind === 'badges' ? 'UPDATE badge_awards SET owner_read=true WHERE id=$1::bigint AND recipient=$2'
    : kind === 'replies' ? `UPDATE review_replies a SET owner_read=true FROM reviews v WHERE a.review_id=v.id
        AND a.id=$1::bigint AND v.user_id=$2 AND a.user_id<>$2`
    : kind === 'answers' ? `UPDATE answers a SET owner_read=true FROM questions q WHERE a.question_id=q.id
        AND a.id=$1::bigint AND q.user_id=$2 AND a.user_id<>$2`
    : `UPDATE ${kind} a SET owner_read = true FROM recipes r
    WHERE a.id = $1::bigint AND r.id = a.recipe_id AND r.author_id = $2 AND a.user_id <> $2`;
  const result = await query(statement, [id, req.user.id]);
  if (!result.rowCount) throw notFound('Notification unavailable.');
  res.json({ ok: true });
}));

async function replaceSet(table, column, userId, items) {
  await tx(async (c) => {
    // Two tabs can replace the same set concurrently, even when it starts empty.
    await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    await c.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
    for (const id of items) await c.query(`INSERT INTO ${table} (user_id, ${column}) VALUES ($1,$2)`, [userId, id]);
  });
}

router.put('/pantry', ah(async (req, res) => {
  const parsed = pantrySchema.parse(req.body);
  // Quietly drop ingredients that were removed or merged since the page loaded.
  const { rows } = await query('SELECT id FROM ingredients WHERE id = ANY($1)', [parsed.items]);
  const known = new Set(rows.map((r) => r.id));
  const items = parsed.items.filter((id) => known.has(id));
  await replaceSet('pantry', 'ingredient_id', req.user.id, items);
  res.json({ items });
}));

router.put('/appliances', ah(async (req, res) => {
  const { items } = appliancesSchema.parse(req.body);
  await replaceSet('user_appliances', 'appliance_id', req.user.id, items);
  res.json({ items });
}));

const visibleRecipe = async (id, user) => {
  const { rows } = await query("SELECT 1 FROM recipes WHERE id = $1 AND (status = 'approved' OR author_id = $2)", [id, user.id]);
  if (!rows.length) throw notFound('Recipe not found.');
};

router.put('/favourites/:recipeId', ah(async (req, res) => {
  await visibleRecipe(req.params.recipeId, req.user);
  await query('INSERT INTO favourites VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.params.recipeId]);
  res.json({ ok: true });
}));

router.delete('/favourites/:recipeId', ah(async (req, res) => {
  await query('DELETE FROM favourites WHERE user_id = $1 AND recipe_id = $2', [req.user.id, req.params.recipeId]);
  res.json({ ok: true });
}));

router.put('/notes/:recipeId', ah(async (req, res) => {
  const { text } = noteSchema.parse(req.body);
  await visibleRecipe(req.params.recipeId, req.user);
  if (!text) await query('DELETE FROM notes WHERE user_id = $1 AND recipe_id = $2', [req.user.id, req.params.recipeId]);
  else {
    await query(`INSERT INTO notes VALUES ($1,$2,$3) ON CONFLICT (user_id, recipe_id) DO UPDATE SET text = EXCLUDED.text`,
      [req.user.id, req.params.recipeId, text]);
  }
  res.json({ text });
}));

export default router;
