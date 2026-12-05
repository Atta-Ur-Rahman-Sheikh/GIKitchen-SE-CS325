// Photos arrive from the browser as data URLs (already resized there). We store them as files
// under /uploads and keep only the path in the database.
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { badRequest } from './errors.js';

export const UPLOAD_DIR = fileURLToPath(new URL('../uploads/', import.meta.url));
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_BYTES = 3 * 1024 * 1024;

export const isUploadPath = (v) => typeof v === 'string' && /^\/uploads\/[\w-]+\.(jpg|png|webp|gif)$/.test(v);

/** Accepts a data URL (saved to disk), an existing /uploads path (kept), or empty (null). */
export async function storeImage(value, label = 'Photo') {
  if (!value) return null;
  if (isUploadPath(value)) return value;
  const m = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!m || !TYPES[m[1]]) throw badRequest(`${label} must be a JPG, PNG, WebP or GIF image.`);
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_BYTES) throw badRequest(`${label} is too large (max 3 MB).`);
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${randomUUID()}.${TYPES[m[1]]}`;
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return `/uploads/${name}`;
}

/** Best-effort removal of files no longer referenced. */
export async function removeImages(paths) {
  await Promise.all(paths.filter(isUploadPath).map((p) => unlink(path.join(UPLOAD_DIR, path.basename(p))).catch(() => {})));
}
