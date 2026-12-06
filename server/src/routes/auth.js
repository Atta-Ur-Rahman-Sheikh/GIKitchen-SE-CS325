import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import { requireAuth, SELF_USER, signToken } from '../auth.js';
import { clientKey, config } from '../config.js';
import { query, tx } from '../db.js';
import { ah, HttpError } from '../errors.js';
import { getSettings } from '../catalog.js';
import { removeImages } from '../images.js';
import { APPLIANCE } from '../shared.js';
import { deleteAccountSchema, loginSchema, passwordChangeSchema, profileSchema, signupSchema } from '../validate.js';

const router = Router();
const limiter = rateLimit({
  keyGenerator: clientKey, validate: false,
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  skip: () => config.isTest,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

const COLOURS = ['#ffd35c', '#f4a3a8', '#cfe8f5', '#d8f0d0', '#e6dcf5', '#ffd9c7'];
const AVATARS = ['chefhat', 'egg', 'tea', 'noodles', 'pot', 'apple', 'cookie', 'cupcake'];
const pick = (list) => list[randomBytes(1)[0] % list.length];

/** Handle from the email's local part, made unique: u2022123@giki.edu.pk -> u2022123 */
async function uniqueHandle(client, email) {
  const base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 20) || 'cook';
  for (let n = 0; n < 50; n++) {
    const handle = n ? `${base}${n + 1}` : base;
    const { rowCount } = await client.query('SELECT 1 FROM users WHERE handle = $1', [handle]);
    if (!rowCount) return handle;
  }
  return `${base}${randomBytes(3).toString('hex')}`;
}

async function assertHostel(hostel) {
  const { hostels } = await getSettings();
  if (!hostels.includes(hostel)) throw new HttpError(400, 'Pick your hostel from the list.', { hostel: 'Pick your hostel from the list.' });
}

router.post('/signup', limiter, ah(async (req, res) => {
  const body = signupSchema.parse(req.body);
  await assertHostel(body.hostel);
  const user = await tx(async (client) => {
    const taken = await client.query('SELECT 1 FROM users WHERE email = $1', [body.email]);
    if (taken.rowCount) throw new HttpError(409, 'An account with that email already exists. Try logging in.', { email: 'Already registered.' });
    const id = `u_${randomBytes(6).toString('hex')}`;
    const handle = await uniqueHandle(client, body.email);
    const { rows: [u] } = await client.query(
      `INSERT INTO users (id, email, password_hash, name, handle, hostel, sprite, colour)
       VALUES ($1,$2,hash_password($3),$4,$5,$6,$7,$8) RETURNING ${SELF_USER}`,
      [id, body.email, body.password, body.name, handle, body.hostel, pick(AVATARS), pick(COLOURS)],
    );
    // Carry over what they set up as a guest.
    const pantry = [...new Set(body.pantry || [])];
    if (pantry.length) {
      await client.query('INSERT INTO pantry SELECT $1, id FROM ingredients WHERE id = ANY($2)', [id, pantry]);
    }
    for (const a of new Set((body.appliances || []).filter((x) => APPLIANCE[x] && x !== 'none'))) {
      await client.query('INSERT INTO user_appliances VALUES ($1,$2)', [id, a]);
    }
    return u;
  });
  res.status(201).json({ token: signToken(user), user });
}));

router.post('/login', limiter, ah(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const { rows: [row] } = await query(
    `SELECT ${SELF_USER}, suspended FROM users WHERE email = $1 AND password_matches($2, password_hash)`, [email, password],
  );
  if (!row) throw new HttpError(401, 'That email and password don’t match.');
  if (row.suspended) throw new HttpError(403, 'This account has been suspended. Contact the GIKitchen team.');
  const { suspended: _, ...user } = row;
  res.json({ token: signToken(user), user });
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.patch('/me', requireAuth, ah(async (req, res) => {
  const body = profileSchema.parse(req.body);
  if (body.hostel) await assertHostel(body.hostel);
  const keys = Object.keys(body);
  if (!keys.length) return res.json({ user: req.user });
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  const { rows: [user] } = await query(`UPDATE users SET ${sets} WHERE id = $1 RETURNING ${SELF_USER}`, [req.user.id, ...keys.map((k) => body[k])]);
  res.json({ user });
}));

router.patch('/password', requireAuth, limiter, ah(async (req, res) => {
  const { current, next } = passwordChangeSchema.parse(req.body);
  const { rowCount } = await query(
    'UPDATE users SET password_hash = hash_password($3) WHERE id = $1 AND password_matches($2, password_hash)', [req.user.id, current, next],
  );
  if (!rowCount) throw new HttpError(400, 'Your current password is wrong.', { current: 'Wrong password.' });
  res.json({ ok: true });
}));

/** Every photo a user uploaded (to clean up storage when the account goes). */
export async function photosOf(userId) {
  const { rows } = await query(
    `SELECT cover AS p FROM recipes WHERE author_id = $1
     UNION ALL SELECT s.photo FROM recipe_steps s JOIN recipes r ON r.id = s.recipe_id WHERE r.author_id = $1
     UNION ALL SELECT photo FROM reviews WHERE user_id = $1
     UNION ALL SELECT rv.photo FROM reviews rv JOIN recipes r ON r.id = rv.recipe_id WHERE r.author_id = $1`, [userId],
  );
  return rows.map((r) => r.p).filter(Boolean);
}

// Delete your own account and everything you posted.
router.delete('/me', requireAuth, limiter, ah(async (req, res) => {
  const { password } = deleteAccountSchema.parse(req.body);
  const { rowCount } = await query('SELECT 1 FROM users WHERE id = $1 AND password_matches($2, password_hash)', [req.user.id, password]);
  if (!rowCount) throw new HttpError(400, 'That password is wrong.', { password: 'Wrong password.' });
  if (req.user.role === 'admin') {
    const { rows: [{ n }] } = await query("SELECT count(*)::int AS n FROM users WHERE role = 'admin'");
    if (n <= 1) throw new HttpError(400, "You're the only admin. Make someone else an admin first.");
  }
  const photos = await photosOf(req.user.id);
  await query('DELETE FROM users WHERE id = $1', [req.user.id]);
  await removeImages(photos);
  res.json({ ok: true });
}));

export default router;
