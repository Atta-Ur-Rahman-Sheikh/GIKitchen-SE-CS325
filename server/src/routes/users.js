// Public profiles: who someone is and what they've done on GIKitchen (badges are worked out from these numbers).
import { Router } from 'express';
import { PUBLIC_USER } from '../auth.js';
import { getSettings } from '../catalog.js';
import { query } from '../db.js';
import { ah, notFound } from '../errors.js';

const router = Router();

/** Counts behind every badge. Only published recipes count towards cooking and sharing. */
export async function userStats(userId) {
  const { challenge } = await getSettings();
  const { rows: [s] } = await query(
    `WITH cooked AS (
       SELECT r.* FROM made_it m JOIN recipes r ON r.id = m.recipe_id WHERE m.user_id = $1 AND r.status = 'approved'
     )
     SELECT
       (SELECT count(*) FROM cooked)::int AS cooked,
       (SELECT count(*) FROM cooked WHERE $2 = ANY(tags))::int AS challenge,
       (SELECT count(*) FROM cooked WHERE 'late-night' = ANY(tags))::int AS "lateNight",
       (SELECT count(*) FROM cooked WHERE meal = 'Breakfast')::int AS breakfast,
       (SELECT count(DISTINCT a) FROM cooked, unnest(appliances) a WHERE a <> 'none')::int AS appliances,
       (SELECT count(*) FROM recipes WHERE author_id = $1 AND status = 'approved')::int AS published,
       (SELECT count(*) FROM reviews WHERE user_id = $1)::int AS reviews,
       (SELECT count(*) FROM reviews WHERE user_id = $1 AND (photo LIKE 'http%' OR photo LIKE '/uploads/%'))::int AS "photoReviews",
       (SELECT count(*) FROM questions WHERE user_id = $1)::int AS questions,
       (SELECT count(*) FROM answers WHERE user_id = $1)::int AS answers,
       (SELECT count(*) FROM reports WHERE user_id = $1 AND kind = 'availability')::int AS "priceUpdates",
       (SELECT count(*) FROM ingredients WHERE added_by = $1)::int AS ingredients,
       (SELECT count(*) FROM made_it m JOIN recipes r ON r.id = m.recipe_id
         WHERE r.author_id = $1 AND m.user_id <> $1 AND r.status = 'approved')::int AS "cooksReceived",
       (SELECT count(*) FROM favourites f JOIN recipes r ON r.id = f.recipe_id
         WHERE r.author_id = $1 AND f.user_id <> $1 AND r.status = 'approved')::int AS "savesReceived"`,
    [userId, challenge.tag],
  );
  return s;
}

router.get('/:handle', ah(async (req, res) => {
  const { rows: [user] } = await query(
    `SELECT ${PUBLIC_USER}, created_at AS joined FROM users WHERE lower(handle) = lower($1) AND NOT suspended`, [req.params.handle],
  );
  if (!user) throw notFound('No one here by that name.');
  res.json({ user, stats: await userStats(user.id) });
}));

export default router;
