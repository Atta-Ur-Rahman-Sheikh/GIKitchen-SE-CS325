import { useCallback, useEffect, useState } from 'react';
import Sprite from '../pixel/Sprite.jsx';
import { api } from '../lib/api.js';
import { badgeProgress } from '../data/meta.js';

/** Loads someone's public profile numbers. */
export function useProfile(handle, version = '') {
  const [state, setState] = useState({ data: null, error: '' });
  const load = useCallback(async () => {
    if (!handle) return;
    try { setState({ data: await api(`/users/${encodeURIComponent(handle)}`, { auth: false }), error: '' }); } catch (err) { setState({ data: null, error: err.message }); }
  }, [handle, version]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

/** Every badge, earned ones first, with progress towards the rest. */
export function BadgeGrid({ stats, compact = false }) {
  const list = badgeProgress(stats).sort((a, b) => b.earned - a.earned);
  const earned = list.filter((b) => b.earned).length;
  return (
    <>
      <p className="small muted" style={{ marginTop: -6 }}>{earned} of {list.length} earned</p>
      <div className={`badge-grid ${compact ? 'compact' : ''}`}>
        {list.map((b) => (
          <div key={b.id} className={`badge ${b.earned ? 'earned' : 'locked'}`} title={b.desc}>
            <Sprite name={b.sprite} size={34} />
            <b className="small">{b.name}</b>
            <span className="badge-desc">{b.desc}</span>
            {!b.earned && b.goal > 1 && (
              <span className="badge-progress" aria-label={`${b.n} of ${b.goal}`}><i style={{ width: `${(b.n / b.goal) * 100}%` }} /><em>{b.n}/{b.goal}</em></span>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
