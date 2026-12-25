import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { disablePush, enablePush, enabledFor, setUnread, supported } from '../lib/push.js';
import { useStore } from '../state/store.jsx';

export default function DeviceAlerts({ unread }) {
  const { me } = useStore();
  const [on, setOn] = useState(() => enabledFor(me.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key, setKey] = useState('');
  const [retry, setRetry] = useState(0);
  const blocked = supported && Notification.permission === 'denied';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const install = ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;

  useEffect(() => {
    if (!supported || blocked || install || on) return;
    let active = true;
    Promise.all([api('/me/push'), navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)])
      .then(([r]) => { if (active) setKey(r.publicKey); })
      .catch(() => { if (active) setError('Could not load alert settings.'); });
    return () => { active = false; };
  }, [retry, blocked, install, on]);

  async function toggle() {
    setError('');
    if (!key && !on) { setRetry(n => n + 1); return; }
    setBusy(true);
    try {
      if (on) await disablePush();
      else {
        await enablePush(me.id, key);
        void setUnread(unread);
      }
      setOn(!on);
    } catch (e) {
      setError(e.status ? e.message : 'Could not change alerts. Check notification permissions and try again.');
    } finally { setBusy(false); }
  }
  const hint = install ? 'For alerts, use Share → Add to Home Screen, then open GIKitchen from its icon.'
    : !supported ? 'This browser supports in-app alerts only.'
    : blocked ? 'Allow notifications in your browser settings to enable alerts.'
    : error || (on ? 'On for this device' : 'Get updates even when GIKitchen is closed.');
  return <div className="device-alerts">
    <div><strong>Device alerts</strong><small role="status">{hint}</small></div>
    {supported && !blocked && !install && <button type="button" className="btn sm white"
      disabled={busy || (!on && !key && !error)} onClick={toggle}>
      {busy ? 'Saving…' : on ? 'Turn off' : error && !key ? 'Retry' : 'Turn on'}
    </button>}
  </div>;
}
