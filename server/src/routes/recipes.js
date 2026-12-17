import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { isStaff, requireAuth, requireModerator } from '../auth.js';
import { assertIngredients, getSettings } from '../catalog.js';
import { query, tx } from '../db.js';
import { ah, badRequest, forbidden, notFound } from '../errors.js';
import { removeImages, storeImage } from '../images.js';
import { loadRecipes, reviewOut } from '../serialize.js';
import { answerSchema, moderateSchema, questionSchema, recipeSchema, reviewSchema } from '../validate.js';

const router = Router();

// The table names come only from this fixed list. Lock the post while counting
// so two simultaneous reactions return counts in the order they commit.
for (const kind of ['question', 'review']) {
  const path = `/${kind}s/:id/like`;
  const changeLike = ah(async (req, res) => {
    const { id } = req.params;
    if (!/^[1-9]\d{0,9}$/.test(id)) throw notFound('Post unavailable.');
    const liked = req.method === 'PUT';
    const result = await tx(async (c) => {
      const { rows: [post] } = await c.query(
        `SELECT p.user_id FROM ${kind}s p JOIN recipes r ON r.id = p.recipe_id
         WHERE p.id = $1::bigint AND r.status = 'approved' FOR UPDATE OF p FOR SHARE OF r`, [id]);
      if (!post) throw notFound('This post is no longer available.');
      if (post.user_id === req.user.id) throw badRequest(`You can't like your own ${kind}.`);
      // Retain the read state so repeatedly liking a post cannot spam its author.
      await c.query(liked
        ? `INSERT INTO ${kind}_likes (post_id, user_id) VALUES ($1, $2)
           ON CONFLICT (post_id, user_id) DO UPDATE SET active = true WHERE NOT ${kind}_likes.active`
        : `UPDATE ${kind}_likes SET active = false, owner_read = true
           WHERE post_id = $1 AND user_id = $2 AND active`, [id, req.user.id]);
      const { rows: [row] } = await c.query(
        `SELECT count(*)::int AS likes FROM ${kind}_likes WHERE post_id = $1 AND active`, [id]);
      return { liked, likes: row.likes };
    });
    res.json(result);
  });
  router.put(path, requireAuth, changeLike);
  router.delete(path, requireAuth, changeLike);
}

const slug = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40) || 'recipe';

async function getRecipe(id) {
  const { rows } = await query('SELECT id, author_id, status, cover FROM recipes WHERE id = $1', [id]);
  if (!rows[0]) throw notFound('Recipe not found.');
  return rows[0];
}

/** Recipes others can interact with: published, or your own. */
async function getInteractive(id, user) {
  const r = await getRecipe(id);
  if (r.status !== 'approved' && r.author_id !== user.id && !isStaff(user)) throw notFound('Recipe not found.');
  return r;
}

/** Checks the parts of a recipe that depend on live data (meal types, tags and ingredients can change). */
async function checkAgainstCatalog(body) {
  const { mealTypes, tags } = await getSettings();
  if (!mealTypes.includes(body.meal)) throw badRequest('Pick a meal type from the list.', { meal: 'Pick a meal type.' });
  const unknownTag = body.tags.find((t) => !tags.includes(t));
  if (unknownTag) throw badRequest(`"${unknownTag}" isn't a tag any more. Remove it and try again.`, { tags: 'Unknown tag.' });
  await assertIngredients(body.ingredients.map((i) => i.id));
}

/** Stores new photos (data URLs); keeps ones already stored. */
async function storePhotos(body, existing = []) {
  const created = [];
  async function save(value, label) {
    const path = await storeImage(value, label);
    if (path && value.startsWith('data:')) created.push(path);
    else if (path && !existing.includes(path)) throw badRequest('Choose a photo from this recipe or upload a new one.');
    return path;
  }
  try {
    const cover = await save(body.cover, 'Cover photo');
    const stepPhotos = [];
    for (const [i, step] of body.steps.entries()) stepPhotos.push(await save(step.photo, `Photo for step ${i + 1}`));
    return { cover, stepPhotos };
  } catch (err) {
    await removeImages(created);
    throw err;
  }
}

async function writeParts(c, id, body, stepPhotos) {
  for (const [pos, i] of body.ingredients.entries()) {
    await c.query('INSERT INTO recipe_ingredients VALUES ($1,$2,$3,$4,$5,$6)', [id, pos, i.id, i.qty, i.note || null, i.optional]);
  }
  for (const [pos, s] of body.steps.entries()) {
    await c.query('INSERT INTO recipe_steps (recipe_id, position, text, tip, photo) VALUES ($1,$2,$3,$4,$5)', [id, pos, s.text, s.tip || null, stepPhotos[pos]]);
  }
}

// Create (goes to the moderation queue)
router.post('/', requireAuth, ah(async (req, res) => {
  const body = recipeSchema.parse(req.body);
  await checkAgainstCatalog(body);
  const { cover, stepPhotos } = await storePhotos(body);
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
      await writeParts(c, id, body, stepPhotos);
    });
  } catch (err) {
    await removeImages([cover, ...stepPhotos].filter(Boolean));
    throw err;
  }
  const [recipe] = await loadRecipes('r.id = $1', [id], { withReason: () => true });
  res.status(201).json({ recipe });
}));

// Edit: the author (goes back to review) or a moderator (stays as it is).
router.put('/:id', requireAuth, ah(async (req, res) => {
  const r = await getRecipe(req.params.id);
  const staff = isStaff(req.user);
  if (r.author_id !== req.user.id && !staff) throw forbidden('You can only edit your own recipes.');
  const body = recipeSchema.parse(req.body);
  await checkAgainstCatalog(body);

  const { rows: oldSteps } = await query('SELECT photo FROM recipe_steps WHERE recipe_id = $1', [r.id]);
  const before = [r.cover, ...oldSteps.map((s) => s.photo)].filter(Boolean);
  const { cover, stepPhotos } = await storePhotos(body, before);
  const after = new Set([cover, ...stepPhotos].filter(Boolean));
  const status = r.author_id === req.user.id && !staff ? 'pending' : r.status;

  try {
    await tx(async (c) => {
      await c.query(
        `UPDATE recipes SET title=$2, description=$3, meal=$4, prep=$5, cook=$6, servings=$7, skill=$8, cleanup=$9, sprite=$10,
           colour=$11, cover=$12, appliances=$13, utensils=$14, tags=$15, notes=$16, status=$17,
           reason = CASE WHEN $17 = 'pending' THEN NULL ELSE reason END, edited_at = now()
         WHERE id = $1`,
        [r.id, body.title, body.desc, body.meal, body.prep, body.cook, body.servings, body.skill, body.cleanup, body.sprite,
          body.colour, cover, body.appliances, body.utensils, body.tags, body.notes, status],
      );
      await c.query('DELETE FROM recipe_ingredients WHERE recipe_id = $1', [r.id]);
      await c.query('DELETE FROM recipe_steps WHERE recipe_id = $1', [r.id]);
      await writeParts(c, r.id, body, stepPhotos);
    });
  } catch (err) {
    await removeImages([...after].filter((p) => !before.includes(p)));
    throw err;
  }
  await removeImages(before.filter((p) => !after.has(p)));
  const [recipe] = await loadRecipes('r.id = $1', [r.id], { withReason: () => true });
  res.json({ recipe });
}));

// Delete: the author, or a moderator
router.delete('/:id', requireAuth, ah(async (req, res) => {
  const r = await getRecipe(req.params.id);
  if (r.author_id !== req.user.id && !isStaff(req.user)) throw forbidden('You can only delete your own recipes.');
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

// Moderation: approve, send back with a reason, or (for a published recipe) take it down for changes.
router.patch('/:id/moderation', requireModerator, ah(async (req, res) => {
  const { status, reason } = moderateSchema.parse(req.body);
  const r = await getRecipe(req.params.id);
  if (r.status === status) throw badRequest(`This recipe is already ${status === 'approved' ? 'published' : status}.`);
  const changed = await query('UPDATE recipes SET status = $2, reason = $3 WHERE id = $1 AND status = $4',
    [r.id, status, status === 'rejected' ? reason : null, r.status]);
  if (!changed.rowCount) throw badRequest('This recipe changed. Refresh before moderating it again.');
  res.json({ ok: true, status });
}));

// Reviews: one per person per recipe (posting again updates it). A "made it" review records the cook for badges.
router.post('/:id/reviews', requireAuth, ah(async (req, res) => {
  const body = reviewSchema.parse(req.body);
  const r = await getInteractive(req.params.id, req.user);
  if (r.status !== 'approved') throw badRequest('You can review a recipe once it is published.');
  if (r.author_id === req.user.id) throw badRequest("You can't review your own recipe.");
  const { rows: [old] } = await query('SELECT photo FROM reviews WHERE recipe_id = $1 AND user_id = $2', [r.id, req.user.id]);
  const photo = await storeImage(body.photo, 'Review photo');
  if (photo && !body.photo.startsWith('data:') && photo !== old?.photo) {
    throw badRequest('Upload a new photo or keep the one on your review.');
  }
  const row = await tx(async (c) => {
    const { rows: [rv] } = await c.query(
      `INSERT INTO reviews (recipe_id, user_id, stars, text, made_it, photo) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (recipe_id, user_id) DO UPDATE SET stars = EXCLUDED.stars, text = EXCLUDED.text,
         made_it = EXCLUDED.made_it, photo = EXCLUDED.photo, created_at = campus_today()
       RETURNING *`,
      [r.id, req.user.id, body.stars, body.text, body.madeIt, photo],
    );
    if (body.madeIt) await c.query('INSERT INTO made_it (user_id, recipe_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, r.id]);
    else await c.query('DELETE FROM made_it WHERE user_id = $1 AND recipe_id = $2', [req.user.id, r.id]);
    return rv;
  }).catch(async (err) => {
    if (photo && photo !== old?.photo) await removeImages([photo]);
    throw err;
  });
  if (old?.photo && old.photo !== photo) await removeImages([old.photo]);
  res.status(old ? 200 : 201).json({ review: reviewOut(row), updated: !!old });
}));

/** Delete something a person posted: their own, or anything for moderators. */
async function deleteOwned(table, id, user) {
  const n = Number(id);
  const { rows: [row] } = await query(`SELECT * FROM ${table} WHERE id = $1`, [Number.isInteger(n) ? n : -1]);
  if (!row) throw notFound('That was already removed.');
  if (row.user_id !== user.id && !isStaff(user)) throw forbidden('You can only remove your own posts.');
  await query(`DELETE FROM ${table} WHERE id = $1`, [row.id]);
  return row;
}

router.delete('/reviews/:rid', requireAuth, ah(async (req, res) => {
  const row = await deleteOwned('reviews', req.params.rid, req.user);
  if (row.photo) await removeImages([row.photo]);
  res.json({ ok: true });
}));

router.post('/reviews/:rid/replies', requireAuth, ah(async (req, res) => {
  const { text } = answerSchema.parse(req.body);
  if (!/^[1-9]\d{0,9}$/.test(req.params.rid)) throw notFound('Review unavailable.');
  const { rows: [reply] } = await query(
    `INSERT INTO review_replies (review_id, user_id, text)
     SELECT v.id, $2, $3 FROM reviews v JOIN recipes r ON r.id = v.recipe_id
     WHERE v.id = $1::bigint AND r.status = 'approved'
     RETURNING id, user_id AS "user", text, created_at AS date`,
    [req.params.rid, req.user.id, text]);
  if (!reply) throw notFound('Review unavailable.');
  res.status(201).json({ reply });
}));

router.delete('/replies/:id', requireAuth, ah(async (req, res) => {
  if (!/^[1-9]\d{0,9}$/.test(req.params.id) || Number(req.params.id) > 2147483647) throw notFound('Reply unavailable.');
  await deleteOwned('review_replies', req.params.id, req.user);
  res.json({ ok: true });
}));

// Questions and answers
router.post('/:id/questions', requireAuth, ah(async (req, res) => {
  const { text } = questionSchema.parse(req.body);
  const r = await getInteractive(req.params.id, req.user);
  const { rows: [q] } = await query('INSERT INTO questions (recipe_id, user_id, text) VALUES ($1,$2,$3) RETURNING *', [r.id, req.user.id, text]);
  res.status(201).json({ question: { id: q.id, recipe: q.recipe_id, user: q.user_id, text: q.text, date: q.created_at, answers: [] } });
}));

router.delete('/questions/:qid', requireAuth, ah(async (req, res) => {
  await deleteOwned('questions', req.params.qid, req.user);
  res.json({ ok: true });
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

router.delete('/answers/:aid', requireAuth, ah(async (req, res) => {
  await deleteOwned('answers', req.params.aid, req.user);
  res.json({ ok: true });
}));

export default router;
