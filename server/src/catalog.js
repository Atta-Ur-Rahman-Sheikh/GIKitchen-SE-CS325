// Shops, ingredients, prices and site settings, read from the database in the shapes the front end uses.
import { query } from './db.js';
import { badRequest } from './errors.js';
import { SETTING_DEFAULTS } from './shared.js';

const num = (v) => (v == null ? null : Number(v));

export const ingredientOut = (r) => ({
  id: r.id,
  name: r.name,
  sprite: r.sprite,
  cat: r.category,
  unit: r.unit,
  grams: num(r.grams),
  pack: { qty: num(r.pack_qty), price: r.pack_price },
  // Nutrition per 100 g, or null when nobody has filled it in yet.
  n: r.kcal == null ? null : { kcal: num(r.kcal), protein: num(r.protein) || 0, carbs: num(r.carbs) || 0, fat: num(r.fat) || 0 },
  always: r.always || undefined,
  status: r.status,
  addedBy: r.added_by || undefined,
});

export const shopOut = (s) => ({ id: s.id, name: s.name, where: s.location, hours: s.hours, sprite: s.sprite, active: s.active, position: s.position });

/** All site settings, stored values over defaults. */
export async function getSettings() {
  const { rows } = await query('SELECT key, value FROM settings');
  return settingsFrom(rows);
}

function settingsFrom(rows) {
  const out = structuredClone(SETTING_DEFAULTS);
  for (const r of rows) if (r.key in out) out[r.key] = r.value;
  return out;
}

export async function loadCatalog() {
  // One database round trip. Aggregate each collection separately to avoid a cross product.
  const { rows: [r] } = await query(`SELECT
    (SELECT json_agg(i ORDER BY lower(i.name)) FROM ingredients i) AS ingredients,
    (SELECT json_agg(s ORDER BY position, name) FROM shops s) AS shops,
    (SELECT json_agg(p) FROM (SELECT ingredient_id AS ingredient, shop_id AS shop,
      price, in_stock AS "inStock", confirmed FROM prices) p) AS prices,
    (SELECT json_agg(s) FROM settings s) AS settings`);
  return { ingredients: (r.ingredients || []).map(ingredientOut), shops: (r.shops || []).map(shopOut),
    prices: r.prices || [], settings: settingsFrom(r.settings || []) };
}

/** Throws a field error for any ingredient id that doesn't exist. */
export async function assertIngredients(ids, field = 'ingredients') {
  if (!ids.length) return;
  const { rows } = await query('SELECT id FROM ingredients WHERE id = ANY($1)', [ids]);
  const known = new Set(rows.map((r) => r.id));
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length) throw badRequest('Some ingredients no longer exist. Remove them and pick again.', { [field]: `Unknown ingredient: ${missing.join(', ')}` });
}

export async function assertShop(id) {
  const { rowCount } = await query('SELECT 1 FROM shops WHERE id = $1', [id]);
  if (!rowCount) throw badRequest('Pick a shop from the list.', { shop: 'Unknown shop.' });
}

/** Lowercase, no punctuation, simple plural removed: "Tomatoes" and "tomato" are the same ingredient. */
const singular = (w) => {
  if (w.length < 4) return w;
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (/(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
};
export const nameKey = (name) => name.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  .split(' ').map(singular).join(' ');

/** An existing ingredient with (nearly) the same name, if any. */
export async function findSimilarIngredient(name, exceptId = null) {
  const { rows } = await query('SELECT id, name FROM ingredients WHERE ($1::text IS NULL OR id <> $1)', [exceptId]);
  const key = nameKey(name);
  return rows.find((r) => nameKey(r.name) === key) || null;
}

/** A url-safe id from a name, unique among ingredients/shops. */
export async function uniqueId(table, name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'item';
  for (let n = 0; n < 100; n++) {
    const id = n ? `${base}${n + 1}` : base;
    const { rowCount } = await query(`SELECT 1 FROM ${table} WHERE id = $1`, [id]);
    if (!rowCount) return id;
  }
  return `${base}${Date.now().toString(36)}`;
}
