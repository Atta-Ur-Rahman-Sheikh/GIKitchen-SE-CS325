// Turn database rows into the shapes the front end already uses.
import { query } from './db.js';
import { photoUrl } from './images.js';

const clean = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined));

/** Load full recipes (with ingredients and steps) matching a WHERE clause on `r`. */
export async function loadRecipes(where = 'TRUE', params = [], { withReason = () => false } = {}) {
  const { rows } = await query(
    `SELECT r.* FROM recipes r WHERE ${where} ORDER BY r.created_at DESC, r.title`, params,
  );
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [ings, steps] = await Promise.all([
    query('SELECT * FROM recipe_ingredients WHERE recipe_id = ANY($1) ORDER BY recipe_id, position', [ids]),
    query('SELECT * FROM recipe_steps WHERE recipe_id = ANY($1) ORDER BY recipe_id, position', [ids]),
  ]);
  const group = (list) => list.rows.reduce((m, x) => ((m[x.recipe_id] ||= []).push(x), m), {});
  const ingBy = group(ings);
  const stepBy = group(steps);
  return rows.map((r) => clean({
    id: r.id,
    title: r.title,
    desc: r.description,
    meal: r.meal,
    prep: r.prep,
    cook: r.cook,
    servings: r.servings,
    skill: r.skill,
    cleanup: r.cleanup,
    sprite: r.sprite,
    colour: r.colour,
    cover: photoUrl(r.cover),
    appliances: r.appliances,
    utensils: r.utensils,
    tags: r.tags,
    notes: r.notes,
    author: r.author_id,
    status: r.status,
    reason: withReason(r) ? r.reason : null,
    created: r.created_at,
    edited: r.edited_at || undefined,
    ingredients: (ingBy[r.id] || []).map((i) => clean({ id: i.ingredient_id, qty: i.qty, note: i.note, optional: i.optional || null })),
    steps: (stepBy[r.id] || []).map((s) => clean({ text: s.text, tip: s.tip, photo: photoUrl(s.photo), sprite: s.sprite })),
  }));
}

export const reviewOut = (r) => clean({
  likes: r.likes, liked: r.liked,
  id: r.id, recipe: r.recipe_id, user: r.user_id, stars: r.stars, text: r.text, madeIt: r.made_it, photo: photoUrl(r.photo), date: r.created_at,
});
