// Photos arrive from the browser as data URLs (already resized there). We store the image once and keep
// only its address in the database: Supabase Storage when configured (the hosted site), otherwise files
// under server/uploads served at /uploads (local development).
// Browsers always load photos from our own site (/api/photos/<name>), never from Supabase directly:
// some phone and campus networks block or crawl on *.supabase.co, which left photos blank on phones.
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { badRequest } from './errors.js';

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_BYTES = 3 * 1024 * 1024;
const NAME = /^[\w-]+\.(jpg|png|webp|gif)$/;
const PROXY = '/api/photos/';

const useStorage = () => Boolean(config.supabaseUrl && config.supabaseKey);
const storageBase = () => `${config.supabaseUrl}/storage/v1/object`;
const publicPrefix = () => `${storageBase()}/public/${config.photoBucket}/`;
const storageHeaders = (extra = {}) => ({ apikey: config.supabaseKey, authorization: `Bearer ${config.supabaseKey}`, ...extra });

export const uploadDir = async () => {
  const { fileURLToPath } = await import('node:url');
  return fileURLToPath(new URL('../uploads/', import.meta.url));
};

/** The file name if `v` is one of our stored photos (either backend), else null. */
function storedName(v) {
  if (typeof v !== 'string') return null;
  let name = null;
  if (v.startsWith('/uploads/')) name = v.slice('/uploads/'.length);
  else if (v.startsWith(PROXY)) name = v.slice(PROXY.length);
  else if (config.supabaseUrl && v.startsWith(publicPrefix())) name = v.slice(publicPrefix().length);
  return name && NAME.test(name) ? name : null;
}

async function save(name, buf, type) {
  if (useStorage()) {
    const res = await fetch(`${storageBase()}/${config.photoBucket}/${name}`, {
      method: 'POST',
      headers: storageHeaders({ 'content-type': type, 'cache-control': 'max-age=2592000' }),
      body: buf,
    });
    if (!res.ok) throw new Error(`Photo upload failed (${res.status}): ${await res.text().catch(() => '')}`);
    return publicPrefix() + name;
  }
  const [{ mkdir, writeFile }, path] = await Promise.all([import('node:fs/promises'), import('node:path')]);
  const dir = await uploadDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), buf);
  return `/uploads/${name}`;
}

/** How a stored photo is saved in the database for this backend. */
const canonical = (name) => (useStorage() ? publicPrefix() + name : `/uploads/${name}`);

/** The address browsers should load a stored photo from (anything else, like a sprite name, is unchanged). */
export function photoUrl(v) {
  const name = storedName(v);
  if (!name) return v;
  return useStorage() ? PROXY + name : `/uploads/${name}`; // local files are already on our own site
}

/** Streams a stored photo to the browser, with long caching (file names never change). */
export async function sendPhoto(name, res) {
  if (!NAME.test(name)) return res.status(404).end();
  if (!useStorage()) return res.redirect(301, `/uploads/${name}`);
  const up = await fetch(`${publicPrefix()}${name}`);
  if (!up.ok) return res.status(up.status === 400 ? 404 : up.status).end();
  const type = up.headers.get('content-type') || 'image/jpeg';
  res.set({ 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable', 'cross-origin-resource-policy': 'cross-origin' });
  res.send(Buffer.from(await up.arrayBuffer()));
}

/** Accepts a data URL (stored), an existing stored photo (kept), or empty (null). */
export async function storeImage(value, label = 'Photo') {
  if (!value) return null;
  const known = storedName(value);
  if (known) return canonical(known);
  const m = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!m || !TYPES[m[1]]) throw badRequest(`${label} must be a JPG, PNG, WebP or GIF image.`);
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_BYTES) throw badRequest(`${label} is too large (max 3 MB).`);
  return save(`${randomUUID()}.${TYPES[m[1]]}`, buf, m[1]);
}

/** Best-effort removal of photos no longer referenced. */
export async function removeImages(values) {
  const names = values.map(storedName).filter(Boolean);
  if (!names.length) return;
  try {
    if (useStorage()) {
      await fetch(`${storageBase()}/${config.photoBucket}`, {
        method: 'DELETE', headers: storageHeaders({ 'content-type': 'application/json' }), body: JSON.stringify({ prefixes: names }),
      });
      return;
    }
    const [{ unlink }, path] = await Promise.all([import('node:fs/promises'), import('node:path')]);
    const dir = await uploadDir();
    await Promise.all(names.map((n) => unlink(path.join(dir, n)).catch(() => {})));
  } catch { /* leftover files are harmless */ }
}

/** Creates the public photo bucket if it doesn't exist yet (used by the setup script). */
export async function ensureBucket() {
  if (!useStorage()) return false;
  const res = await fetch(`${config.supabaseUrl}/storage/v1/bucket`, {
    method: 'POST',
    headers: storageHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ id: config.photoBucket, name: config.photoBucket, public: true, file_size_limit: MAX_BYTES, allowed_mime_types: Object.keys(TYPES) }),
  });
  const text = await res.text();
  if (!res.ok && !/already exists|Duplicate/i.test(text)) throw new Error(`Couldn't create the photo bucket (${res.status}): ${text}`);
  return true;
}
