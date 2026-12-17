import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { BADGE_STATS, RARITIES } from '../../../client/src/data/meta.js';
import { BADGE_ICONS } from '../../../client/src/pixel/sprites.js';
import { query } from '../db.js';
import { ah, notFound, badRequest } from '../errors.js';

const router = Router();
const badge = z.object({
  name: z.string().trim().min(2, 'Enter a badge name.').max(40).transform((s) => s.replace(/\s+/g, ' ')),
  desc: z.string().trim().min(3, 'Describe the badge.').max(150),
  sprite: z.string().refine((s) => BADGE_ICONS.includes(s), 'Choose a badge icon.'),
  rarity: z.enum(RARITIES),
  stat: z.enum(Object.keys(BADGE_STATS)),
  goal: z.number().int().min(1).max(100000),
  active: z.boolean(),
});
router.get('/', ah(async (req, res) => {
  const { rows } = await query(`
    SELECT b.id,b.name,b.description AS "desc",b.sprite,b.rarity,b.stat,b.goal,b.active,
      ARRAY(SELECT recipient FROM badge_awards WHERE badge_id=b.id ORDER BY notified_at DESC) AS recipients
    FROM badges b ORDER BY b.position`);
  res.json({ badges: rows });
}));

async function save(req, res) {
  const b = badge.parse(req.body);
  const id = req.params.id || randomUUID();
  const result = await query(req.params.id
    ? 'UPDATE badges SET name=$2,description=$3,sprite=$4,rarity=$5,stat=$6,goal=$7,active=$8 WHERE id=$1'
    : 'INSERT INTO badges(id,name,description,sprite,rarity,stat,goal,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [id,b.name,b.desc,b.sprite,b.rarity,b.stat,b.stat === 'manual' ? 1 : b.goal,b.active]);
  if (!result.rowCount) throw notFound('Badge no longer exists.');
  res.status(req.params.id ? 200 : 201).json({ id });
}
router.post('/', ah(save));
router.put('/:id', ah(save));
router.delete('/:id', ah(async (req, res) => {
  const result = await query('DELETE FROM badges WHERE id=$1', [req.params.id]);
  if (!result.rowCount) throw notFound('Badge no longer exists.');
  res.json({ ok: true });
}));
router.put('/:id/awards/:user', ah(async (req, res) => {
  const result = await query(`INSERT INTO badge_awards (badge_id,recipient,granted_by)
    SELECT b.id,u.id,$3 FROM badges b CROSS JOIN users u
    WHERE b.id=$1 AND b.active AND u.id=$2 AND NOT u.suspended
    ON CONFLICT (badge_id,recipient) DO NOTHING`, [req.params.id, req.params.user, req.user.id]);
  if (!result.rowCount) throw badRequest('Already awarded or unavailable. Refresh the badge list.');
  res.json({ ok: true });
}));
router.delete('/:id/awards/:user', ah(async (req, res) => {
  const result = await query('DELETE FROM badge_awards WHERE badge_id=$1 AND recipient=$2', [req.params.id, req.params.user]);
  if (!result.rowCount) throw notFound('Award no longer exists.');
  res.json({ ok: true });
}));
export default router;
