// Bug reports and ideas sent to the GIKitchen team. Anyone can send one; moderators and admins read them.
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireModerator } from '../auth.js';
import { clientKey, config } from '../config.js';
import { query } from '../db.js';
import { ah, notFound } from '../errors.js';
import { feedbackSchema, feedbackUpdateSchema } from '../validate.js';

const router = Router();
const limiter = rateLimit({
  keyGenerator: clientKey, validate: false,
  windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: 'Thanks! That is a lot of notes for one hour. Please try again later.' },
});

const shape = (f) => ({
  id: f.id, kind: f.kind, text: f.text, page: f.page, contact: f.contact, device: f.device,
  status: f.status, note: f.note, date: f.created_at, user: f.user_id,
});

router.post('/', limiter, ah(async (req, res) => {
  const b = feedbackSchema.parse(req.body);
  await query('INSERT INTO feedback (user_id, kind, text, page, contact, device) VALUES ($1,$2,$3,$4,$5,$6)',
    [req.user?.id || null, b.kind, b.text, b.page, b.contact, b.device]);
  res.status(201).json({ ok: true });
}));

router.get('/', requireModerator, ah(async (req, res) => {
  const { rows } = await query('SELECT * FROM feedback ORDER BY (status = \'open\') DESC, created_at DESC, id DESC LIMIT 300');
  res.json({ feedback: rows.map(shape) });
}));

router.patch('/:id', requireModerator, ah(async (req, res) => {
  const b = feedbackUpdateSchema.parse(req.body);
  const id = Number(req.params.id);
  const { rows: [f] } = await query(
    'UPDATE feedback SET status = coalesce($2, status), note = coalesce($3, note) WHERE id = $1 RETURNING *',
    [Number.isInteger(id) ? id : -1, b.status ?? null, b.note ?? null],
  );
  if (!f) throw notFound('Note not found.');
  res.json({ feedback: shape(f) });
}));

router.delete('/:id', requireModerator, ah(async (req, res) => {
  const id = Number(req.params.id);
  const { rowCount } = await query('DELETE FROM feedback WHERE id = $1', [Number.isInteger(id) ? id : -1]);
  if (!rowCount) throw notFound('Note not found.');
  res.json({ ok: true });
}));

export default router;
