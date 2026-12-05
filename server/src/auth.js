import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { query } from './db.js';
import { forbidden, unauthorized } from './errors.js';

export const hashPassword = (pw) => bcrypt.hash(pw, 10);
export const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);
export const signToken = (user) => jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiry });

export const PUBLIC_USER = 'id, name, handle, hostel, bio, sprite, colour, role';
export const SELF_USER = `${PUBLIC_USER}, email`;

/** Reads the Bearer token if present. Sets req.user (or null). Bad/expired tokens are a 401. */
export async function optionalAuth(req, res, next) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  req.user = null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const { rows } = await query(`SELECT ${SELF_USER} FROM users WHERE id = $1`, [payload.sub]);
    if (!rows[0]) return next(unauthorized('Your account no longer exists. Please log in again.'));
    req.user = rows[0];
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return next(unauthorized('Your session has expired. Please log in again.'));
    }
    return next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) return next(unauthorized());
  return next();
}

export function requireModerator(req, res, next) {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== 'moderator') return next(forbidden('Only moderators can do that.'));
  return next();
}
