import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import BadgeArt from '../pixel/BadgeMedal.jsx';
import { Modal } from './ui.jsx';
import { api } from '../lib/api.js';
import { CHALLENGE, RARITIES, BADGE_STATS, badgeProgress, chefLevel, chefPoints, POINTS_PER_LEVEL } from '../data/meta.js';

/** Loads someone's public profile numbers. */
export function useProfile(handle, version = '') {
  const [state, setState] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!handle) return;
    let active = true;
    api(`/users/${encodeURIComponent(handle)}`, { auth: false })
      .then((data) => { if (active) setState({ handle, data }); })
      .catch((err) => { if (active) setState({ handle, error: err.message, status: err.status }); });
    return () => { active = false; };
  }, [handle, version, attempt]);
  const reload = () => { setState(null); retry((n) => n + 1); };
  return { ...(state?.handle === handle ? state : null), reload };
}

function BadgeStatus({ badge: b }) {
  if (b.earned) return null;
  if (b.stat === 'manual') return <span className="badge-state">Admin award</span>;
  return <span className="badge-progress"><i style={{ width: (b.n / b.goal) * 100 + '%' }} /><em>{b.n} / {b.goal}</em></span>;
}

export function BadgeCard({ badge: b, onOpen, reveal = false }) {
  const Frame = onOpen ? 'button' : 'article';
  return <Frame data-tier={b.rarity} data-badge-id={b.id} className={`badge pixel ${b.earned ? 'earned' : 'locked'}${reveal ? ' badge-reveal' : ''}`}
    {...(onOpen && { type: 'button', 'aria-haspopup': 'dialog', onClick: () => onOpen(b.id) })}>
    <span className="rarity">{b.rarity}</span>
    <BadgeArt badge={b} />
    <b>{b.name}</b>
    <span className="badge-desc">{b.desc}</span>
    <BadgeStatus badge={b} />
  </Frame>;
}

function BadgeDetails({ badge: b, close }) {
  return <Modal label={b.name} onClose={close}>
    <div className={b.earned ? 'badge-detail badge-reveal' : 'badge-detail'} data-tier={b.rarity}>
      <span className="rarity">{b.rarity}</span>
      <BadgeArt badge={b} />
      <h2>{b.name}</h2>
      <p>{b.desc}</p>
      {!b.earned && b.stat !== 'manual' && <small>{BADGE_STATS[b.stat]}</small>}
      <BadgeStatus badge={b} />
    </div>
  </Modal>;
}

// Only spotlight one new medal on a visit to Me. Public profiles never change this history.
function useNewBadge(ownerId, stats, grid, filter) {
  const [fresh, setFresh] = useState(null);
  useEffect(() => {
    if (!ownerId || !grid.current) return;
    const key = 'gikitchen:seen-badges:' + ownerId;
    const ids = badgeProgress(stats).filter(b => b.earned).map(b => b.id);
    let known;
    try { known = new Set(JSON.parse(localStorage.getItem(key) || '[]')); }
    catch { return; }
    function remember() {
      try { localStorage.setItem(key, JSON.stringify(ids)); } catch { /* Optional history. */ }
    }
    const added = ids.find(id => !known.has(id));
    if (!added || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      remember();
      return;
    }
    const card = [...grid.current.children].find(el => el.dataset.badgeId === added);
    if (!card) return;
    function reveal() { setFresh(added); remember(); }
    if (!window.IntersectionObserver) { reveal(); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.5) return;
      observer.disconnect();
      reveal();
    }, { threshold: 0.5 });
    observer.observe(card);
    return () => observer.disconnect();
  }, [ownerId, stats, grid, filter]);
  return [fresh, () => setFresh(null)];
}

export function BadgeGrid({ stats, earnedOnly = false, ownerId }) {
  const [opened, setOpened] = useState(null);
  const [filter, setFilter] = useState('All');
  const grid = useRef(null);
  const [fresh, finishReveal] = useNewBadge(ownerId, stats, grid, filter);
  const list = badgeProgress(stats).sort((a, b) => b.earned - a.earned ||
    RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
  const earned = list.filter((b) => b.earned);
  const items = earnedOnly ? earned : list;
  const visible = items.filter((b) => filter === 'All' || b.rarity === filter ||
    (filter === 'Earned' && b.earned) || (filter === 'Locked' && !b.earned));
  const selected = visible.find((b) => b.id === opened);
  if (!list.length) return <p className="muted">No badges available yet.</p>;
  return <>
    <div className="row between badge-filter">
      <span>{earned.length} of {list.length} earned</span>
      <select aria-label="Filter badges" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="All">All badges</option>
        {!earnedOnly && <><option>Earned</option><option>Locked</option></>}
        {RARITIES.map((r) => <option key={r}>{r}</option>)}
      </select>
    </div>
    <div className="badge-grid" ref={grid} onAnimationEnd={(e) => {
      if (e.animationName === 'medal-reveal') finishReveal();
    }}>
      {visible.map((b) => <BadgeCard key={b.id} badge={b} onOpen={setOpened} reveal={b.earned && b.id === fresh} />)}
    </div>
    {selected && <BadgeDetails badge={selected} close={() => setOpened(null)} />}
    {!visible.length && <p role="status" className="muted">No matching badges.</p>}
  </>;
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
    ['book', s.published, 'recipes shared'], ['plate', s.cooked, 'cooked'], ['star', s.reviews, 'reviews'],
    ['reply', s.answers, 'answers'], ['heart', s.cooksReceived, 'times others cooked their recipes'],
  ];
  return (
    <details className="profile-stats">
      <summary className="btn sm white">
        <Sprite name="chart" size={20} /> Profile stats
      </summary>
      <div className="stat-row">
        {tiles.map(([sp, n, l]) => (
          <div key={l} className="pixel panel stat-tile"><Sprite name={sp} size={26} /><b>{n || 0}</b><span className="small muted">{l}</span></div>
        ))}
      </div>
    </details>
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
  const next = badgeProgress(stats).filter((b) => !b.earned && b.stat !== 'manual')
    .sort((a, b) => b.n / b.goal - a.n / a.goal || a.goal - b.goal)[0];
  if (!next) return null;
  const [path, label] = NEXT_STEP[next.stat] || ['/explore', 'Explore recipes'];
  const to = path || `/explore?tag=${CHALLENGE.tag}`;
  return (
    <section className="pixel panel next-badge" data-tier={next.rarity}>
      <h2>Next badge</h2>
      <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
        <BadgeArt badge={next} />
        <div className="grow">
          <b className="px">{next.name}</b> <span data-tier={next.rarity} className="rarity">{next.rarity}</span>
          <div className="small muted">{next.desc}</div>
          <span className="badge-progress" aria-label={`${next.n} of ${next.goal}`}><i style={{ width: `${(next.n / next.goal) * 100}%` }} /><em>{next.n}/{next.goal}</em></span>
        </div>
      </div>
      <Link to={to} className="btn sm" style={{ marginTop: 12 }}>{label}</Link>
    </section>
  );
}
