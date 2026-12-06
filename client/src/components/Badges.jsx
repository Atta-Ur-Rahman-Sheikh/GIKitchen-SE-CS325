import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { api } from '../lib/api.js';
import { CHALLENGE, badgeProgress, chefLevel, chefPoints, POINTS_PER_LEVEL } from '../data/meta.js';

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

/** Chef level with how far it is to the next one. */
export function LevelBar({ stats, showNext = true }) {
  const level = chefLevel(stats);
  const into = chefPoints(stats) % POINTS_PER_LEVEL;
  return (
    <div className="level" title="Points: cook a recipe +2, share a recipe +4, review, answer, ask, update a price or add an ingredient +1">
      <span className="tag butter">Chef level {level}</span>
      <span className="level-bar" aria-hidden="true"><i style={{ width: `${(into / POINTS_PER_LEVEL) * 100}%` }} /></span>
      {showNext && <span className="small muted">{POINTS_PER_LEVEL - into} {POINTS_PER_LEVEL - into === 1 ? 'point' : 'points'} to level {level + 1}</span>}
    </div>
  );
}

/** The numbers people care about, as tiles. */
export function StatRow({ stats: s }) {
  const tiles = [
    ['pot', s.published, 'recipes shared'], ['chefhat', s.cooked, 'cooked'], ['star', s.reviews, 'reviews'],
    ['hand', s.answers, 'answers'], ['heart', s.cooksReceived, 'times others cooked their recipes'],
  ];
  return (
    <div className="stat-row">
      {tiles.map(([sp, n, l]) => (
        <div key={l} className="pixel panel stat-tile"><Sprite name={sp} size={26} /><b>{n || 0}</b><span className="small muted">{l}</span></div>
      ))}
    </div>
  );
}

// Where to go to work towards each kind of badge.
const NEXT_STEP = {
  cooked: ['/explore', 'Find something to cook'], challenge: [null, 'See challenge recipes'],
  lateNight: ['/explore?tag=late-night', 'See late-night recipes'], breakfast: ['/explore?meal=Breakfast', 'See breakfasts'],
  appliances: ['/explore', 'Try another appliance'], published: ['/add', 'Share a recipe'], cooksReceived: ['/add', 'Share a recipe'],
  reviews: ['/explore', 'Review a recipe'], photoReviews: ['/explore', 'Review with a photo'], questions: ['/explore', 'Ask about a recipe'],
  answers: ['/explore', 'Help answer questions'], priceUpdates: ['/guide', 'Update a price'], ingredients: ['/guide', 'Add an ingredient'],
};

/** The badge someone is closest to, with a button that helps them get it. */
export function NextBadge({ stats }) {
  const next = badgeProgress(stats).filter((b) => !b.earned)
    .sort((a, b) => b.n / b.goal - a.n / a.goal || a.goal - b.goal)[0];
  if (!next) return <section className="pixel panel next-badge"><h2>Every badge earned</h2><p className="small muted">You've done it all. Legend.</p></section>;
  const [path, label] = NEXT_STEP[next.stat] || ['/explore', 'Explore recipes'];
  const to = path || `/explore?tag=${CHALLENGE.tag}`;
  return (
    <section className="pixel panel next-badge">
      <h2>Next badge</h2>
      <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
        <span className="next-badge-art"><Sprite name={next.sprite} size={40} /></span>
        <div className="grow">
          <b className="px">{next.name}</b>
          <div className="small muted">{next.desc}</div>
          <span className="badge-progress" aria-label={`${next.n} of ${next.goal}`}><i style={{ width: `${(next.n / next.goal) * 100}%` }} /><em>{next.n}/{next.goal}</em></span>
        </div>
      </div>
      <Link to={to} className="btn sm" style={{ marginTop: 12 }}>{label}</Link>
    </section>
  );
}
