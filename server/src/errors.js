import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const badRequest = (msg, fields) => new HttpError(400, msg, fields);
export const unauthorized = (msg = 'Please log in first.') => new HttpError(401, msg);
export const forbidden = (msg = "You don't have permission to do that.") => new HttpError(403, msg);
export const notFound = (msg = 'Not found.') => new HttpError(404, msg);

/** Wrap async route handlers so thrown errors reach the error middleware. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    const fields = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_';
      if (!fields[key]) fields[key] = issue.message;
    }
    return res.status(400).json({ error: err.issues[0]?.message || 'Invalid data.', fields });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.fields });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too big. Try smaller photos.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed request.' });
  if (err.code === '23505') return res.status(409).json({ error: 'That already exists.' });
  if (err.code === '23503') return res.status(400).json({ error: 'Something referenced in that request no longer exists.' });
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
}
