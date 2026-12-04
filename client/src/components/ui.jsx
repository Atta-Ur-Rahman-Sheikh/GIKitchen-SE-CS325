import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { INGREDIENTS } from '../data/ingredients.js';
import { USERS, APPLIANCE } from '../data/meta.js';
import { avgRating, costPerServing, effortIndex } from '../lib/recipeMath.js';
import { useStore } from '../state/store.jsx';

export function EffortFlames({ score, size = 18, label = true }) {
  return (
    <span className="effort" title={`Effort ${score} of 5`} aria-label={`Effort ${score} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Sprite key={n} name="flame" size={size} className={n > score ? 'off' : ''} />)}
      {label && <span className="sr-only">Effort {score} of 5</span>}
    </span>
  );
}

export function Stars({ value, size = 18, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  if (!onChange) {
    return (
      <span className="stars" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => <Sprite key={n} name="star" size={size} className={n > Math.round(shown) ? 'off' : ''} />)}
      </span>
    );
  }
  return (
    <span className="stars" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onMouseEnter={() => setHover(n)} onClick={() => onChange(n)}>
          <Sprite name="star" size={size} className={n > shown ? 'off' : ''} />
        </button>
      ))}
    </span>
  );
}

export function Avatar({ userId, size = 36 }) {
  const u = USERS[userId] || USERS.me;
  return (
    <span className="avatar" style={{ width: size, height: size, background: u.colour }} title={u.name}>
      <Sprite name={u.sprite} size={size * 0.7} />
    </span>
  );
}

export function UserLink({ userId }) {
  const u = USERS[userId] || USERS.me;
  return <span className="px">@{u.handle}</span>;
}

export function Toast() {
  const { toast } = useStore();
  if (!toast) return null;
  return (
    <div className="toast pixel" role="status" key={toast.id}>
      <Sprite name={toast.sprite} size={28} /> {toast.msg}
    </div>
  );
}

export function Modal({ onClose, children, label }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal pixel" role="dialog" aria-modal="true" aria-label={label}>
        <button className="btn white sm close" onClick={onClose} aria-label="Close">✕</button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function RecipeCard({ recipe, match }) {
  const { reviews, favourites, toggleFav } = useStore();
  const rs = reviews.filter((r) => r.recipe === recipe.id);
  const effort = effortIndex(recipe);
  const fav = favourites.includes(recipe.id);
  return (
    <Link to={`/recipe/${recipe.id}`} className="card pixel">
      <div className="card-art" style={{ background: recipe.colour }}>
        <Sprite name={recipe.sprite} size={84} title={recipe.title} />
        <button
          className="btn white icon sm corner"
          aria-label={fav ? 'Remove from favourites' : 'Save to favourites'}
          onClick={(e) => { e.preventDefault(); toggleFav(recipe.id); }}
        >
          <Sprite name="heart" size={18} className={fav ? '' : 'off'} style={fav ? undefined : { opacity: 0.3, filter: 'grayscale(1)' }} />
        </button>
        <span className="badge-l chips">
          {recipe.appliances.map((a) => (
            <span key={a} className="tag" title={APPLIANCE[a]?.name} style={{ background: 'var(--paper)', padding: '0 3px', display: 'inline-flex' }}>
              <Sprite name={APPLIANCE[a]?.sprite} size={20} />
            </span>
          ))}
        </span>
      </div>
      <div className="card-body">
        <h3>{recipe.title}</h3>
        <div className="card-meta">
          <span><Sprite name="clock" size={16} /> {recipe.prep + recipe.cook} min</span>
          <span><Sprite name="coin" size={16} /> Rs {costPerServing(recipe)}/serving</span>
        </div>
        {match && (
          <div>
            <div className={`bar ${match.status}`}><i style={{ width: `${match.pct}%` }} /></div>
            <div className="small" style={{ marginTop: 4 }}>
              {match.status === 'ready' ? <b>You can cook this now!</b> : <>Missing: <b>{match.missing.map((m) => INGREDIENTS.find((i) => i.id === m.id)?.name).join(', ')}</b></>}
            </div>
          </div>
        )}
        <div className="card-foot">
          <EffortFlames score={effort.score} size={16} />
          <span className="row" style={{ gap: 4 }}>
            <Stars value={avgRating(rs)} size={14} /> <small className="muted">({rs.length})</small>
          </span>
        </div>
      </div>
    </Link>
  );
}

/** Pixel-ish donut chart drawn with SVG arcs. */
export function PieChart({ data, size = 140 }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = 15.9155; // circumference = 100
  let acc = 0;
  return (
    <svg width={size} height={size} viewBox="0 0 42 42" role="img" aria-label={data.map((d) => `${d.label} ${Math.round((d.value / total) * 100)}%`).join(', ')}>
      <circle cx="21" cy="21" r={r} fill="var(--paper)" stroke="var(--ink)" strokeWidth="9.5" />
      {data.map((d) => {
        const pct = (d.value / total) * 100;
        const el = (
          <circle key={d.label} cx="21" cy="21" r={r} fill="transparent" stroke={d.colour} strokeWidth="7"
            strokeDasharray={`${pct} ${100 - pct}`} strokeDashoffset={25 - acc} />
        );
        acc += pct;
        return el;
      })}
      <circle cx="21" cy="21" r="10.5" fill="var(--paper)" stroke="var(--ink)" strokeWidth="1" />
    </svg>
  );
}

/** Searchable dropdown for ingredients (autocomplete). */
export function IngredientPicker({ onPick, exclude = [], placeholder = 'Search ingredients… e.g. egg, rice, chilli' }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef(null);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    return INGREDIENTS.filter((i) => !i.always && !exclude.includes(i.id) && (!t || i.name.toLowerCase().includes(t) || i.cat.toLowerCase().includes(t))).slice(0, 12);
  }, [q, exclude]);

  useEffect(() => {
    const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pick = (ing) => { onPick(ing); setQ(''); setActive(0); setOpen(false); };

  return (
    <div className="picker" ref={ref}>
      <input
        type="search" value={q} placeholder={placeholder} aria-label="Search ingredients"
        role="combobox" aria-expanded={open} aria-controls="ing-list" aria-autocomplete="list"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); setOpen(true); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && open && results[active]) { e.preventDefault(); pick(results[active]); }
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && results.length > 0 && (
        <ul className="picker-list" id="ing-list" role="listbox">
          {results.map((i, idx) => (
            <li key={i.id} role="option" aria-selected={idx === active} onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setActive(idx)}>
              <Sprite name={i.sprite} size={24} /> {i.name} <span className="cat">{i.cat}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
