// Ingredients, shops, prices and site settings.
// Any signed-in student can add an ingredient (it's usable at once, marked "new" until a moderator checks it).
// Moderators edit, merge and remove ingredients and set prices. Admins manage shops and site settings.
import { Router } from 'express';
import { requireAdmin, requireAuth, requireModerator } from '../auth.js';
import {
  assertShop, findSimilarIngredient, getSettings, ingredientOut, shopOut, uniqueId,
} from '../catalog.js';
import { query, tx } from '../db.js';
import { ah, badRequest, HttpError, notFound } from '../errors.js';
import { UNITS } from '../shared.js';
import {
  ingredientCreateSchema, ingredientUpdateSchema, mergeSchema, priceSchema, SETTING_SCHEMAS, shopOrderSchema, shopSchema,
} from '../validate.js';

const router = Router();
const DAILY_ADD_LIMIT = 15;
const fixedGrams = (unit) => UNITS.find((u) => u.id === unit)?.grams;

async function getIngredient(id) {
  const { rows: [row] } = await query('SELECT * FROM ingredients WHERE id = $1', [id]);
  if (!row) throw notFound('Ingredient not found.');
  return row;
}

async function assertCategory(category) {
  const { categories } = await getSettings();
  if (!categories.includes(category)) throw badRequest('Pick a category from the list.', { category: 'Pick a category.' });
}

async function assertNewName(name, exceptId = null) {
  const similar = await findSimilarIngredient(name, exceptId);
  if (similar) {
    throw new HttpError(409, `"${similar.name}" is already in the list. Use that one instead.`, { name: `Already listed as "${similar.name}".` });
  }
}

// --- Ingredients ---

router.post('/ingredients', requireAuth, ah(async (req, res) => {
  const body = ingredientCreateSchema.parse(req.body);
  await assertCategory(body.category);
  await assertNewName(body.name);
  if (body.shop) await assertShop(body.shop);
  const { rows: [{ n }] } = await query(
    "SELECT count(*)::int AS n FROM ingredients WHERE added_by = $1 AND created_at > now() - interval '1 day'", [req.user.id],
  );
  if (n >= DAILY_ADD_LIMIT) throw new HttpError(429, `You've added ${n} ingredients today. Try again tomorrow.`);

  const id = await uniqueId('ingredients', body.name);
  const grams = fixedGrams(body.unit) ?? body.grams ?? 1;
  const row = await tx(async (c) => {
    const { rows: [ing] } = await c.query(
      `INSERT INTO ingredients (id, name, sprite, category, unit, grams, pack_qty, pack_price, status, added_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'new',$9) RETURNING *`,
      [id, body.name, body.sprite, body.category, body.unit, grams, body.packQty ?? 1, body.packPrice ?? body.price ?? null, req.user.id],
    );
    if (body.shop) {
      await c.query('INSERT INTO prices (ingredient_id, shop_id, price, in_stock) VALUES ($1,$2,$3,TRUE)', [id, body.shop, body.price]);
    }
    return ing;
  });
  res.status(201).json({ ingredient: ingredientOut(row) });
}));

router.patch('/ingredients/:id', requireModerator, ah(async (req, res) => {
  const ing = await getIngredient(req.params.id);
  const body = ingredientUpdateSchema.parse(req.body);
  if (body.category) await assertCategory(body.category);
  if (body.name && body.name.toLowerCase() !== ing.name.toLowerCase()) await assertNewName(body.name, ing.id);
  const unit = body.unit ?? ing.unit;
  const cols = {
    name: body.name, category: body.category, unit: body.unit, sprite: body.sprite,
    grams: fixedGrams(unit) ?? body.grams, pack_qty: body.packQty, pack_price: body.packPrice,
    kcal: body.kcal, protein: body.protein, carbs: body.carbs, fat: body.fat, always: body.always, status: body.status,
  };
  // packPrice and nutrients may be cleared on purpose (null); everything else only changes when given.
  const clearable = new Set(['pack_price', 'kcal', 'protein', 'carbs', 'fat']);
  const entries = Object.entries(cols).filter(([k, v]) => v !== undefined && (v !== null || clearable.has(k)));
  if (entries.length) {
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    await query(`UPDATE ingredients SET ${sets} WHERE id = $1`, [ing.id, ...entries.map(([, v]) => v)]);
  }
  res.json({ ingredient: ingredientOut(await getIngredient(ing.id)) });
}));

// Mark a student-added ingredient as checked.
router.post('/ingredients/:id/approve', requireModerator, ah(async (req, res) => {
  const ing = await getIngredient(req.params.id);
  await query("UPDATE ingredients SET status = 'approved' WHERE id = $1", [ing.id]);
  res.json({ ok: true });
}));

// Fold a duplicate into another ingredient: recipes, pantries, prices and reports move over.
router.post('/ingredients/:id/merge', requireModerator, ah(async (req, res) => {
  const { into } = mergeSchema.parse(req.body);
  const from = await getIngredient(req.params.id);
  const to = await getIngredient(into);
  if (from.id === to.id) throw badRequest("Pick a different ingredient to merge into.");
  await tx(async (c) => {
    await c.query(
      `DELETE FROM recipe_ingredients a WHERE a.ingredient_id = $1
         AND EXISTS (SELECT 1 FROM recipe_ingredients b WHERE b.recipe_id = a.recipe_id AND b.ingredient_id = $2)`, [from.id, to.id],
    );
    await c.query('UPDATE recipe_ingredients SET ingredient_id = $2 WHERE ingredient_id = $1', [from.id, to.id]);
    await c.query('INSERT INTO pantry (user_id, ingredient_id) SELECT user_id, $2 FROM pantry WHERE ingredient_id = $1 ON CONFLICT DO NOTHING', [from.id, to.id]);
    await c.query(
      `INSERT INTO prices (ingredient_id, shop_id, price, in_stock, confirmed)
       SELECT $2, shop_id, price, in_stock, confirmed FROM prices WHERE ingredient_id = $1 ON CONFLICT DO NOTHING`, [from.id, to.id],
    );
    await c.query('UPDATE reports SET ingredient_id = $2 WHERE ingredient_id = $1', [from.id, to.id]);
    await c.query('DELETE FROM ingredients WHERE id = $1', [from.id]);
  });
  res.json({ ok: true, into: to.id });
}));

router.delete('/ingredients/:id', requireModerator, ah(async (req, res) => {
  const ing = await getIngredient(req.params.id);
  const { rows: [{ n }] } = await query('SELECT count(DISTINCT recipe_id)::int AS n FROM recipe_ingredients WHERE ingredient_id = $1', [ing.id]);
  if (n) throw new HttpError(409, `${n} recipe${n === 1 ? ' uses' : 's use'} ${ing.name}. Merge it into another ingredient instead.`);
  await query('DELETE FROM ingredients WHERE id = $1', [ing.id]);
  res.json({ ok: true });
}));

// --- Prices ---

router.put('/prices', requireModerator, ah(async (req, res) => {
  const p = priceSchema.parse(req.body);
  await getIngredient(p.ingredient);
  await assertShop(p.shop);
  await query(
    `INSERT INTO prices (ingredient_id, shop_id, price, in_stock, confirmed) VALUES ($1,$2,$3,$4,campus_today())
     ON CONFLICT (ingredient_id, shop_id) DO UPDATE SET price = EXCLUDED.price, in_stock = EXCLUDED.in_stock, confirmed = campus_today()`,
    [p.ingredient, p.shop, p.price, p.inStock],
  );
  res.json({ ok: true });
}));

router.delete('/prices/:ingredient/:shop', requireModerator, ah(async (req, res) => {
  await query('DELETE FROM prices WHERE ingredient_id = $1 AND shop_id = $2', [req.params.ingredient, req.params.shop]);
  res.json({ ok: true });
}));

// --- Shops (admins) ---

async function getShop(id) {
  const { rows: [row] } = await query('SELECT * FROM shops WHERE id = $1', [id]);
  if (!row) throw notFound('Shop not found.');
  return row;
}

router.post('/shops', requireAdmin, ah(async (req, res) => {
  const s = shopSchema.parse(req.body);
  const { rowCount } = await query('SELECT 1 FROM shops WHERE lower(name) = lower($1)', [s.name]);
  if (rowCount) throw new HttpError(409, 'A shop with that name already exists.', { name: 'Already exists.' });
  const id = await uniqueId('shops', s.name);
  const { rows: [row] } = await query(
    `INSERT INTO shops (id, name, location, hours, sprite, active, position)
     VALUES ($1,$2,$3,$4,$5,$6,(SELECT coalesce(max(position), -1) + 1 FROM shops)) RETURNING *`,
    [id, s.name, s.where, s.hours, s.sprite, s.active],
  );
  res.status(201).json({ shop: shopOut(row) });
}));

router.patch('/shops/:id', requireAdmin, ah(async (req, res) => {
  const shop = await getShop(req.params.id);
  const s = shopSchema.parse(req.body);
  const { rowCount } = await query('SELECT 1 FROM shops WHERE lower(name) = lower($1) AND id <> $2', [s.name, shop.id]);
  if (rowCount) throw new HttpError(409, 'Another shop already has that name.', { name: 'Already exists.' });
  const { rows: [row] } = await query(
    'UPDATE shops SET name=$2, location=$3, hours=$4, sprite=$5, active=$6 WHERE id=$1 RETURNING *',
    [shop.id, s.name, s.where, s.hours, s.sprite, s.active],
  );
  res.json({ shop: shopOut(row) });
}));

router.put('/shops/order', requireAdmin, ah(async (req, res) => {
  const { ids } = shopOrderSchema.parse(req.body);
  await tx(async (c) => {
    for (const [pos, id] of ids.entries()) await c.query('UPDATE shops SET position = $2 WHERE id = $1', [id, pos]);
  });
  res.json({ ok: true });
}));

router.delete('/shops/:id', requireAdmin, ah(async (req, res) => {
  const shop = await getShop(req.params.id);
  await query('DELETE FROM shops WHERE id = $1', [shop.id]); // its prices and price reports go with it
  res.json({ ok: true });
}));

// --- Site settings (admins) ---

router.put('/settings/:key', requireAdmin, ah(async (req, res) => {
  const schema = SETTING_SCHEMAS[req.params.key];
  if (!schema) throw notFound('Unknown setting.');
  const value = schema.parse(req.body);
  if (req.params.key === 'challenge') {
    const { tags } = await getSettings();
    if (!tags.includes(value.tag)) throw badRequest('Pick one of the site tags for the challenge.', { tag: 'Unknown tag.' });
  }
  await query(
    `INSERT INTO settings (key, value, updated_at, updated_by) VALUES ($1,$2,now(),$3)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now(), updated_by = EXCLUDED.updated_by`,
    [req.params.key, JSON.stringify(value), req.user.id],
  );
  res.json({ key: req.params.key, value });
}));

router.delete('/settings/:key', requireAdmin, ah(async (req, res) => {
  if (!SETTING_SCHEMAS[req.params.key]) throw notFound('Unknown setting.');
  await query('DELETE FROM settings WHERE key = $1', [req.params.key]); // back to the default
  res.json({ ok: true });
}));

export default router;
