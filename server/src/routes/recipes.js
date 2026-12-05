import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { requireAuth, requireModerator } from '../auth.js';
import { query, tx } from '../db.js';
import { ah, badRequest, forbidden, notFound } from '../errors.js';
import { removeImages, storeImage } from '../images.js';
import { loadRecipes, reviewOut } from '../serialize.js';
import { answerSchema, moderateSchema, questionSchema, recipeSchema, reviewSchema } from '../validate.js';

const router = Router();

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40) || 'recipe';

async function getRecipe(id) {
  const { rows } = await query('SELECT id, author_id, status, cover FROM recipes WHERE id = $1', [id]);
  if (!rows[0]) throw notFound('Recipe not found.');
  return rows[0];
}

/** Recipes others can interact with: published, or your own. */
async function getInteractive(id, user) {
  const r = await getRecipe(id);
  if (r.status !== 'approved' && r.author_id !== user.id && user.role !== 'moderator') throw notFound('Recipe not found.');
  return r;
}

// Create (goes to the moderation queue)
router.post('/', requireAuth, ah(async (req, res) => {
  const body = recipeSchema.parse(req.body);
  const cover = await storeImage(body.cover, 'Cover photo');
  const stepPhotos = [];
  for (const [i, s] of body.steps.entries()) stepPhotos.push(await storeImage(s.photo, `Photo for step ${i + 1}`));
  const id = `${slug(body.title)}-${randomBytes(3).toString('hex')}`;
  try {
    await tx(async (c) => {
      await c.query(
        `INSERT INTO recipes (id, author_id, title, description, meal, prep, cook, servings, skill, cleanup, sprite, colour, cover,
           appliances, utensils, tags, notes, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'pending')`,
        [id, req.user.id, body.title, body.desc, body.meal, body.prep, body.cook, body.servings, body.skill, body.cleanup,
          body.sprite, body.colour, cover, body.appliances, body.utensils, body.tags, body.notes],
      );
      for (const [pos, i] of body.ingredients.entries()) {
        await c.query('INSERT INTO recipe_ingredients VALUES ($1,$2,$3,$4,$5,$6)', [id, pos, i.id, i.qty, i.note || null, i.optional]);
      }
      for (const [pos, s] of body.steps.entries()) {
        await c.query('INSERT INTO recipe_steps (recipe_id, position, text, tip, photo) VALUES ($1,$2,$3,$4,$5)', [id, pos, s.text, s.tip || null, stepPhotos[pos]]);
      }
    });
  } catch (err) {
    await removeImages([cover, ...stepPhotos].filter(Boolean));
    throw err;
  }
  const [recipe] = await loadRecipes('r.id = $1', [id], { withReason: () => true });
  res.status(201).json({ recipe });
}));

// Delete: the author, or a moderator
router.delete('/:id', requireAuth, ah(async (req, res) => {
  const r = await getRecipe(req.params.id);
  if (r.author_id !== req.user.id && req.user.role !== 'moderator') throw forbidden('You can only delete your own recipes.');
  const files = [r.cover];
  const [steps, reviews] = await Promise.all([
    query('SELECT photo FROM recipe_steps WHERE recipe_id = $1', [r.id]),
    query('SELECT photo FROM reviews WHERE recipe_id = $1', [r.id]),
  ]);
  files.push(...steps.rows.map((x) => x.photo), ...reviews.rows.map((x) => x.photo));
  await query('DELETE FROM recipes WHERE id = $1', [r.id]); // cascades to everything attached
  await removeImages(files.filter(Boolean));
  res.json({ ok: true });
}));

// Moderation
router.patch('/:id/moderation', requireModerator, ah(async (req, res) => {
  const { status, reason } = moderateSchema.parse(req.body);
  const r = await getRecipe(req.params.id);
  if (r.status !== 'pending') throw badRequest('This recipe has already been reviewed.');
  await query('UPDATE recipes SET status = $2, reason = $3 WHERE id = $1', [r.id, status, status === 'rejected' ? reason : null]);
  res.json({ ok: true, status });
}));

// Reviews (a "made it" review also records the cook for badges)
router.post('/:id/reviews', requireAuth, ah(async (req, res) => {
  const body = reviewSchema.parse(req.body);
  const r = await getInteractive(req.params.id, req.user);
  if (r.status !== 'approved') throw badRequest('You can review a recipe once it is published.');
  const photo = await storeImage(body.photo, 'Review photo');
  const row = await tx(async (c) => {
    const { rows: [rv] } = await c.query(
      'INSERT INTO reviews (recipe_id, user_id, stars, text, made_it, photo) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [r.id, req.user.id, body.stars, body.text, body.madeIt, photo],
    );
    if (body.madeIt) await c.query('INSERT INTO made_it (user_id, recipe_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, r.id]);
    return rv;
  });
  res.status(201).json({ review: reviewOut(row) });
}));

// Questions and answers
router.post('/:id/questions', requireAuth, ah(async (req, res) => {
  const { text } = questionSchema.parse(req.body);
  const r = await getInteractive(req.params.id, req.user);
  const { rows: [q] } = await query('INSERT INTO questions (recipe_id, user_id, text) VALUES ($1,$2,$3) RETURNING *', [r.id, req.user.id, text]);
  res.status(201).json({ question: { id: q.id, recipe: q.recipe_id, user: q.user_id, text: q.text, date: q.created_at, answers: [] } });
}));

router.post('/questions/:qid/answers', requireAuth, ah(async (req, res) => {
  const { text } = answerSchema.parse(req.body);
  const qid = Number(req.params.qid);
  if (!Number.isInteger(qid)) throw notFound('Question not found.');
  const { rows: [q] } = await query('SELECT recipe_id FROM questions WHERE id = $1', [qid]);
  if (!q) throw notFound('Question not found.');
  await getInteractive(q.recipe_id, req.user);
  const { rows: [a] } = await query('INSERT INTO answers (question_id, user_id, text) VALUES ($1,$2,$3) RETURNING *', [qid, req.user.id, text]);
  res.status(201).json({ answer: { id: a.id, user: a.user_id, text: a.text, date: a.created_at } });
}));

export default router;
