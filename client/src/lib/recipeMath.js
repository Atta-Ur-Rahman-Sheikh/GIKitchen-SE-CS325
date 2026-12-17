import { ING } from '../data/ingredients.js';

const required = (r) => r.ingredients.filter((i) => !i.optional && !ING[i.id]?.always);

/** Cost per serving in PKR, based on campus pack prices (optional items and unknown prices excluded). */
export function costPerServing(recipe) {
  const total = required(recipe).reduce((sum, i) => {
    const ing = ING[i.id];
    return ing && ing.pack?.price != null ? sum + (i.qty * ing.pack.price) / (ing.pack.qty || 1) : sum;
  }, 0);
  return Math.round(total / recipe.servings);
}

/** Required ingredients we don't know the price or nutrition of yet (so totals are estimates). */
export function unknownInfo(recipe) {
  const req = required(recipe).map((i) => ING[i.id]).filter(Boolean);
  return { price: req.filter((g) => g.pack?.price == null).map((g) => g.name), nutrition: req.filter((g) => !g.n).map((g) => g.name) };
}

/** Approximate nutrition per serving: { kcal, protein, carbs, fat } in kcal / grams. */
export function nutritionPerServing(recipe) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  required(recipe).forEach((i) => {
    const ing = ING[i.id];
    if (!ing?.n) return;
    const grams = i.qty * ing.grams;
    for (const k of Object.keys(t)) t[k] += (ing.n[k] * grams) / 100;
  });
  for (const k of Object.keys(t)) t[k] = Math.round(t[k] / recipe.servings);
  return t;
}

const band = (v, cuts) => { let s = 1; for (const c of cuts) if (v > c) s++; return Math.min(s, 5); };

/**
 * Effort Index 1–5 with a breakdown (scope doc F6).
 * Time 35%, number of steps 20%, skill 25%, cleanup 20%.
 */
export function effortIndex(recipe) {
  const total = recipe.prep + recipe.cook;
  const parts = [
    { key: 'time', label: 'Time', value: band(total, [10, 20, 35, 50]), note: `${total} min total`, w: 0.35 },
    { key: 'steps', label: 'Steps', value: band(recipe.steps.length, [2, 3, 4, 5]), note: `${recipe.steps.length} steps`, w: 0.2 },
    { key: 'skill', label: 'Skill', value: [1, 3, 5][recipe.skill - 1] ?? 3, note: ['Beginner', 'Some practice', 'Confident cook'][recipe.skill - 1], w: 0.25 },
    { key: 'cleanup', label: 'Cleanup', value: [1, 3, 5][recipe.cleanup - 1] ?? 3, note: ['One mug or bowl', 'A few things to wash', 'Big cleanup'][recipe.cleanup - 1], w: 0.2 },
  ];
  const score = Math.max(1, Math.min(5, Math.round(parts.reduce((s, p) => s + p.value * p.w, 0))));
  const label = ['', 'Super easy', 'Easy', 'Medium', 'Takes effort', 'Project'][score];
  return { score, label, parts };
}

/**
 * Match a recipe against a pantry (scope doc F3/F4).
 * Returns null if the recipe needs an appliance the user does not have.
 */
export function matchRecipe(recipe, pantry, appliances) {
  const okAppliance = recipe.appliances.every((a) => a === 'none' || appliances.has(a));
  if (!okAppliance) return null;
  const req = required(recipe);
  const missing = req.filter((i) => !pantry.has(i.id));
  const have = req.length - missing.length;
  const pct = req.length ? Math.round((have / req.length) * 100) : 100;
  const status = missing.length === 0 ? 'ready' : missing.length <= 2 ? 'almost' : 'far';
  return { recipe, pct, missing, status };
}

export function rankMatches(recipes, pantry, appliances) {
  return recipes
    .map((r) => matchRecipe(r, pantry, appliances))
    .filter(Boolean)
    .sort((a, b) => a.missing.length - b.missing.length || b.pct - a.pct || effortIndex(a.recipe).score - effortIndex(b.recipe).score);
}

const NICE = { 0.25: '¼', 0.5: '½', 0.75: '¾', 0.33: '⅓', 0.67: '⅔' };
export function formatQty(qty, unit) {
  const whole = Math.floor(qty);
  const frac = Math.round((qty - whole) * 100) / 100;
  let n;
  if (qty > 0 && qty < 0.01) n = '<0.01';
  else if (unit === 'g' || unit === 'ml') n = qty < 1 ? String(Math.round(qty * 100) / 100) : String(Math.round(qty));
  else if (frac === 0) n = String(whole);
  else if (NICE[frac]) n = (whole ? whole : '') + NICE[frac];
  else n = String(Math.round(qty * 100) / 100);
  const units = { pc: '', slice: qty > 1 ? 'slices' : 'slice', g: 'g', ml: 'ml', tsp: 'tsp', tbsp: 'tbsp', bunch: 'bunch' };
  const u = units[unit] ?? unit;
  return u ? (unit === 'g' || unit === 'ml' ? `${n}${u}` : `${n} ${u}`) : n;
}

export function avgRating(reviews) {
  if (!reviews.length) return 0;
  return Math.round((reviews.reduce((s, r) => s + r.stars, 0) / reviews.length) * 10) / 10;
}

/** What a shop price buys, e.g. "12 pcs" or "500g". Spoon-measured items are sold as one pack, so they get no label. */
export function packLabel(ing) {
  const q = ing?.pack?.qty;
  if (!q || q <= 1 || ing.unit === 'tsp' || ing.unit === 'tbsp') return '';
  if (ing.unit === 'g' || ing.unit === 'ml') return q >= 1000 ? `${q / 1000}${ing.unit === 'g' ? 'kg' : 'L'}` : `${q}${ing.unit}`;
  return `${q} ${{ pc: 'pcs', bunch: 'bunches' }[ing.unit] || `${ing.unit}s`}`;
}

/** Today's date on campus (Pakistan time) as YYYY-MM-DD. */
export function campusToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
}

export function daysAgo(iso) {
  // Compare calendar days in local time ('2026-12-05' means that day here, not UTC midnight).
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  const now = new Date();
  const diff = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 86400000);
  if (diff <= 0) return 'today';
  if (diff === 1) return 'yesterday';
  if (diff < 7) return `${diff} days ago`;
  if (diff < 30) return `${Math.round(diff / 7)} wk ago`;
  return `${Math.round(diff / 30)} mo ago`;
}
