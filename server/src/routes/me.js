// The signed-in user's own kitchen: pantry, appliances, favourites and private notes.
import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { query, tx } from '../db.js';
import { ah, notFound } from '../errors.js';
import { appliancesSchema, noteSchema, pantrySchema } from '../validate.js';

const router = Router();
router.use(requireAuth);

async function replaceSet(table, column, userId, items) {
  await tx(async (c) => {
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
