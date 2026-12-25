import { Router } from 'express';
import { z } from 'zod';
import { buildPushPayload } from '@block65/webcrypto-web-push';
import { requireAuth } from './auth.js';
import { query, tx } from './db.js';
import { badRequest } from './errors.js';
import { inboxQuery } from './routes/me.js';

// Only browser push services can be delivery targets. Never follow a redirect.
function allowedEndpoint(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.hash &&
      u.pathname.length > 1 && (
        ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(u.hostname) ||
        /^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname) ||
        /^[a-z0-9-]+\.push\.apple\.com$/.test(u.hostname));
  } catch { return false; }
}
const endpoint = z.string().max(1800).refine(allowedEndpoint, 'Unsupported browser push service.');
const device = z.object({ endpoint, keys: z.object({
  auth: z.string().regex(/^[\w-]{22}={0,2}$/),
  p256dh: z.string().regex(/^[\w-]{87}=?$/),
}) });

export const pushRoutes = Router();
pushRoutes.use(requireAuth);
pushRoutes.get('/', async (req, res) => {
  const { rows } = await query('SELECT public_key FROM push_identity');
  res.json({ publicKey: rows[0].public_key });
});
pushRoutes.put('/', async (req, res) => {
  const sub = device.parse(req.body);
  try {
    await crypto.subtle.importKey('raw', Buffer.from(sub.keys.p256dh, 'base64url'),
      { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  } catch { throw badRequest('Invalid device key. Please enable alerts again.'); }
  await tx(async c => {
    await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [req.user.id]);
    const { rows } = await c.query('SELECT count(*) FROM push_devices WHERE user_id=$1 AND endpoint<>$2',
      [req.user.id, sub.endpoint]);
    if (+rows[0].count >= 10) throw badRequest('Turn off alerts on an older device first.');
    await c.query(`INSERT INTO push_devices(endpoint,user_id,keys) VALUES ($1,$2,$3)
      ON CONFLICT(endpoint) DO UPDATE SET keys=excluded.keys, user_id=excluded.user_id,
      delivered=CASE WHEN push_devices.user_id=excluded.user_id THEN push_devices.delivered ELSE now() END,
      failures=0,retry_at=now()`, [sub.endpoint, req.user.id, sub.keys]);
  });
  res.json({ ok: true });
});
pushRoutes.delete('/', async (req, res) => {
  await query('DELETE FROM push_devices WHERE user_id=$1 AND endpoint=$2', [req.user.id, endpoint.parse(req.body?.endpoint)]);
  res.json({ ok: true });
});

// The same grouped inbox as the UI. Claim each device briefly, preserving timestamp
// precision across JS and SQL. Opening alerts never replays the existing backlog.
const claim = `WITH due AS (
  SELECT d.endpoint, activity.n, activity.latest
  FROM push_devices d JOIN users u ON u.id=d.user_id
  CROSS JOIN LATERAL (
    SELECT count(*)::int n, max(notified_at) latest
    FROM (${inboxQuery().replaceAll('$1', 'd.user_id')}) inbox WHERE NOT read
  ) activity
  WHERE NOT u.suspended AND d.retry_at <= now() AND activity.latest > d.delivered
  ORDER BY d.retry_at LIMIT 20 FOR UPDATE OF d SKIP LOCKED
)
UPDATE push_devices d SET retry_at=now()+interval '2 minutes' FROM due
WHERE d.endpoint=due.endpoint
RETURNING d.endpoint,d.keys,d.user_id,due.n,due.latest::text AS latest`;

export async function deliverPush(send = fetch) {
  const { rows } = await query(claim);
  if (!rows.length) return;
  const { rows: [identity] } = await query('SELECT public_key,private_key FROM push_identity');
  async function deliver(row) {
    const args = [row.endpoint, row.user_id];
    let status;
    try {
      if (!allowedEndpoint(row.endpoint)) throw new Error('Unsupported endpoint');
      const request = await buildPushPayload({
        data: { unread: row.n },
        options: { ttl: 1800, topic: 'gikitchen-inbox' },
      }, { endpoint: row.endpoint, keys: row.keys }, {
        subject: 'https://gikitchen.atta-dev.workers.dev/',
        publicKey: identity.public_key, privateKey: identity.private_key.d,
      });
      const result = await send(row.endpoint, { ...request, redirect: 'error', signal: AbortSignal.timeout(6000) });
      status = result.status;
      await result.body?.cancel().catch(() => {});
    } catch { status = 0; }
    const where = 'WHERE endpoint=$1 AND user_id=$2';
    if (status >= 200 && status < 300) {
      await query('UPDATE push_devices SET delivered=greatest(delivered,$3), failures=0, retry_at=now() ' + where, [...args,row.latest]);
    } else if (status === 404 || status === 410) {
      await query('DELETE FROM push_devices ' + where, args);
    } else {
      await query(`UPDATE push_devices SET failures=failures+1,
        retry_at=now()+interval '1 minute' * power(2,least(failures,6)) ` + where, args);
      console.warn('Push service unavailable', status);
    }
  }
  // Stay within the Worker's concurrent outbound connection limit.
  for (let i = 0; i < rows.length; i += 4) await Promise.all(rows.slice(i, i + 4).map(deliver));
}
