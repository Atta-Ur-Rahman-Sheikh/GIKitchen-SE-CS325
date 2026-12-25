import { api } from './api.js';

const KEY = 'gikitchen:alerts';
export const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export function enabledFor(id) {
  try { return !!id && localStorage.getItem(KEY) === id && supported && Notification.permission === 'granted'; }
  catch { return false; }
}

// Check on startup too. A browser may discard the subscription separately from site data.
export async function checkDevice(id) {
  if (!supported) return;
  const owner = localStorage.getItem(KEY);
  if (!owner) return;
  if (owner !== id || Notification.permission !== 'granted') return disablePush({ localOnly: true });
  const reg = await navigator.serviceWorker.register('/sw.js');
  const sub = await reg.pushManager.getSubscription();
  if (!sub) localStorage.removeItem(KEY);
}

export async function setUnread(count) {
  try {
    if (count) await navigator.setAppBadge?.(count);
    else {
      await navigator.clearAppBadge?.();
      const reg = await navigator.serviceWorker?.getRegistration();
      const alerts = await reg?.getNotifications?.({ tag: 'gikitchen-inbox' });
      alerts?.forEach(alert => alert.close());
    }
  } catch { /* Badge support varies by phone and installation mode. */ }
}

export async function enablePush(id, publicKey) {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Allow notifications in your browser settings to get alerts.');
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg?.active) throw new Error('Alerts are not ready yet.');
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: publicKey,
  });
  try {
    localStorage.setItem(KEY, id);
    await api('/me/push', { method: 'PUT', body: sub.toJSON() });
  } catch (err) {
    await sub.unsubscribe().catch(() => {});
    localStorage.removeItem(KEY);
    throw err;
  }
}

export async function disablePush({ localOnly = false } = {}) {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
  void setUnread(0);
  if (!supported) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  if (localOnly) return sub.unsubscribe();
  // Revoke locally even if the session expired or the server is unreachable.
  const results = await Promise.allSettled([
    sub.unsubscribe(),
    api('/me/push', { method: 'DELETE', body: { endpoint: sub.endpoint }, keepalive: true, timeout: 3000 }),
  ]);
  if (results.every(r => r.status === 'rejected')) throw new Error('Could not turn off alerts. Please retry.');
}
