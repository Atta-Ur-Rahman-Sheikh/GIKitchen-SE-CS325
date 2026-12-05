import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { randomBytes } from 'node:crypto';
import { checkPassword, hashPassword, requireAuth, SELF_USER, signToken } from '../auth.js';
import { config } from '../config.js';
import { query, tx } from '../db.js';
import { ah, HttpError } from '../errors.js';
import { APPLIANCE, ING } from '../shared.js';
import { loginSchema, profileSchema, signupSchema } from '../validate.js';

const router = Router();
const limiter = rateLimit({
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

router.post('/signup', limiter, ah(async (req, res) => {
  const body = signupSchema.parse(req.body);
  const user = await tx(async (client) => {
    const taken = await client.query('SELECT 1 FROM users WHERE email = $1', [body.email]);
    if (taken.rowCount) throw new HttpError(409, 'An account with that email already exists. Try logging in.', { email: 'Already registered.' });
    const id = `u_${randomBytes(6).toString('hex')}`;
    const handle = await uniqueHandle(client, body.email);
    const { rows: [u] } = await client.query(
      `INSERT INTO users (id, email, password_hash, name, handle, hostel, sprite, colour)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${SELF_USER}`,
      [id, body.email, await hashPassword(body.password), body.name, handle, body.hostel, pick(AVATARS), pick(COLOURS)],
    );
    // Carry over what they set up as a guest.
    for (const ing of new Set((body.pantry || []).filter((x) => ING[x]))) {
      await client.query('INSERT INTO pantry VALUES ($1,$2)', [id, ing]);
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
  const { rows: [row] } = await query(`SELECT ${SELF_USER}, password_hash FROM users WHERE email = $1`, [email]);
  if (!row || !(await checkPassword(password, row.password_hash))) {
    throw new HttpError(401, 'That email and password don’t match.');
  }
  const { password_hash: _, ...user } = row;
  res.json({ token: signToken(user), user });
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.patch('/me', requireAuth, ah(async (req, res) => {
  const body = profileSchema.parse(req.body);
  const keys = Object.keys(body);
  if (!keys.length) return res.json({ user: req.user });
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  const { rows: [user] } = await query(`UPDATE users SET ${sets} WHERE id = $1 RETURNING ${SELF_USER}`, [req.user.id, ...keys.map((k) => body[k])]);
  res.json({ user });
}));

export default router;
