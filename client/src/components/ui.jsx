import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { INGREDIENTS } from '../data/ingredients.js';
import { APPLIANCE } from '../data/meta.js';
import { avgRating, costPerServing, effortIndex } from '../lib/recipeMath.js';
import { useStore } from '../state/store.jsx';
import NewIngredient from './NewIngredient.jsx';

export function EffortFlames({ score, size = 18, label = true }) {
  return (
    <span className="effort" title={`Effort ${score} of 5`} aria-label={`Effort ${score} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Sprite key={n} name="flame" size={size} outline={n > score} />)}
      {label && <span className="sr-only">Effort {score} of 5</span>}
    </span>
  );
}

const EFFORT_TONE = ['', 'mint', 'mint', 'butter', 'peach', 'pink'];

/** Effort as a readable pill: flame + label, coloured by difficulty. */
export function EffortPill({ effort }) {
  return (
    <span className={`pill ${EFFORT_TONE[effort.score]}`} title={`Effort ${effort.score} of 5`}>
      <Sprite name="flame" size={18} /> {effort.label}
    </span>
  );
}

/** Rating as one star + number, so it stays legible at card size. */
export function RatingPill({ value, count }) {
  if (!count) return <span className="pill plain">New</span>;
  return (
    <span className="pill plain" title={`${value} out of 5 from ${count} review${count > 1 ? 's' : ''}`}>
      <Sprite name="star" size={18} /> <b>{value.toFixed(1)}</b>{count > 1 && <span className="muted">({count})</span>}
    </span>
  );
}

export function Stars({ value, size = 18, onChange }) {
  const [hover, setHover] = useState(0);
  const [spark, setSpark] = useState(0);
  const shown = hover || value;
  if (!onChange) {
    return (
      <span className="stars" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => <Sprite key={n} name="star" size={size} outline={n > Math.round(shown)} />)}
      </span>
    );
  }
  return (
    <span className="stars" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(n); }}
          onClick={() => { setHover(0); setSpark((s) => s + 1); onChange(n); }}>
          <Sprite name="star" size={size} outline={n > shown} />
          {spark > 0 && value === n && <span key={spark} className="rating-glint" aria-hidden="true" />}
        </button>
      ))}
    </span>
  );
}

/** Someone's avatar. Pass link to make it open their profile. */
export function Avatar({ userId, size = 36, link = false }) {
  const { userOf } = useStore();
  const u = userOf(userId);
  const face = (
    <span className="avatar" style={{ width: size, height: size, background: u.colour }} title={u.name}>
      <Sprite name={u.sprite} size={size * 0.7} />
    </span>
  );
  return link && u.handle && u.id ? <Link to={`/u/${u.handle}`} className="avatar-link" aria-label={`${u.name}'s profile`}>{face}</Link> : face;
}

/** Display name that opens the person's profile. */
export function UserLink({ userId, suffix = '' }) {
  const { userOf } = useStore();
  const u = userOf(userId);
  if (!u.id) return <span className="px muted">{u.name}{suffix}</span>;
  return <Link to={`/u/${u.handle}`} className="px user-link">{u.name}{suffix}</Link>;
}

/** Back button: goes back in the app's history, or to a sensible page when opened from a shared link. */
export function BackButton({ to = '/', label = 'Back' }) {
  const navigate = useNavigate();
  return (
    <button type="button" className="btn sm white" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(to))}>
      ← {label}
    </button>
  );
}

export function Toast() {
  const { toast } = useStore();
  if (!toast) return null;
  return (
    <div className={`toast pixel ${toast.kind === 'error' ? 'error' : ''}`} role={toast.kind === 'error' ? 'alert' : 'status'} key={toast.id}>
      <Sprite name={toast.sprite} size={28} /><span>{toast.msg}</span>
    </div>
  );
}

export function Modal({ onClose, children, label, busy = false }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const initial = window.matchMedia('(pointer: fine)').matches && dialog.current.querySelector('[data-initial-focus]');
    (initial || dialog.current).focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = prev;
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  const onKey = (e) => {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (!busy) onClose();
    }
    if (e.key !== 'Tab') return;
    const items = [...dialog.current.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
      .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
    const first = items[0], last = items.at(-1);
    if (!first || e.target === dialog.current || e.target === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    }
  };
  return createPortal(
    <div className="modal-bg" onMouseDown={(e) => !busy && e.target === e.currentTarget && onClose()}>
      <div className="modal pixel" ref={dialog} tabIndex={-1} onKeyDown={onKey} role="dialog" aria-modal="true" aria-label={label}>
        <button type="button" disabled={busy} className="btn white sm close" onClick={onClose} aria-label="Close">✕</button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Recipe cover: the uploaded photo if there is one (and it loads), otherwise the pixel icon. */
export function RecipeArt({ recipe, cover = recipe.cover, size = 84, className = '', loading = 'lazy' }) {
  const [loaded, setLoaded] = useState(null);
  const [broken, setBroken] = useState(null);
  const showPhoto = cover && broken !== cover;
  return <>
    {(!showPhoto || loaded !== cover) && <Sprite name={recipe.sprite} size={size} title={showPhoto ? undefined : recipe.title} className={className} />}
    {showPhoto && <img key={cover} src={cover} alt={recipe.title} className={`cover-img ${className}`}
      loading={loading} decoding="async" onLoad={() => setLoaded(cover)} onError={() => setBroken(cover)} />}
  </>;
}

/** Full-screen photo viewer: arrows, swipe on phones, arrow keys, and Esc to close. */
export function Lightbox({ images, index, onIndex, onClose }) {
  const img = images[index];
  const many = images.length > 1;
  const go = (d) => onIndex((index + d + images.length) % images.length);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [index]);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (many && e.key === 'ArrowRight') go(1);
      if (many && e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  });
  const touch = useRef(null);
  const onTouchStart = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e) => {
    if (!touch.current) return;
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = e.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (many && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) onClose(); // swipe down to close
  };
  if (!img) return null;
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={img.caption || 'Photo'} onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <button type="button" className="btn white sm lb-close" onClick={onClose} aria-label="Close photo">✕</button>
      {many && <button type="button" className="btn white lb-nav prev" onClick={() => go(-1)} aria-label="Previous photo">‹</button>}
      <figure className="lb-figure">
        {failed
          ? <div className="lb-failed pixel"><Sprite name="camera" size={48} /><p>This photo couldn't be loaded.</p></div>
          : <img src={img.src} alt={img.caption || ''} onError={() => setFailed(true)} />}
        {(img.caption || many) && (
          <figcaption>
            {many && <b className="lb-count">{index + 1}/{images.length}</b>}
            {img.title && <span className="px">{img.title}</span>}
            {img.caption && <span>{img.caption}</span>}
          </figcaption>
        )}
      </figure>
      {many && <button type="button" className="btn white lb-nav next" onClick={() => go(1)} aria-label="Next photo">›</button>}
    </div>,
    document.body,
  );
}

/** "Are you sure?" dialog for destructive actions. */
export function ConfirmDialog({ title, children, confirmLabel = 'Delete', onConfirm, onCancel, busy = false }) {
  const cancelRef = useRef(null);
  useEffect(() => { cancelRef.current?.focus(); }, []);
  return (
    <Modal onClose={onCancel} label={title} busy={busy}>
      <div className="confirm">
        <Sprite name="warning" size={48} />
        <h2>{title}</h2>
        <div className="muted">{children}</div>
        <div className="row confirm-actions">
          <button type="button" className="btn white" ref={cancelRef} onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="btn critical" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Shown in place of a page that needs an account. */
export function LoginPrompt({ sprite = 'key', title = 'Log in to continue', children }) {
  const next = encodeURIComponent(window.location.hash.replace(/^#/, '') || '/');
  return (
    <div className="empty pixel login-prompt">
      <Sprite name={sprite} size={72} className="float" />
      <h2>{title}</h2>
      {children && <p className="muted">{children}</p>}
      <div className="row" style={{ justifyContent: 'center' }}>
        <Link className="btn red" to={`/login?next=${next}`}>Log in</Link>
        <Link className="btn white" to={`/login?mode=signup&next=${next}`}>Create account</Link>
      </div>
    </div>
  );
}

export function SaveButton({ recipe, compact = false }) {
  const { favourites, toggleFav } = useStore();
  const [pending, setPending] = useState(false);
  const [burst, setBurst] = useState(false);
  const fav = favourites.includes(recipe.id);
  async function toggle() {
    if (pending) return;
    // Only animate the button that was pressed, even when a recipe appears twice.
    setBurst(false);
    setPending(true);
    try { setBurst(await toggleFav(recipe.id)); }
    finally { setPending(false); }
  }
  return (
    <button type="button" className={compact ? 'btn white icon sm corner' : `btn ${fav ? 'red' : 'white'}`}
      disabled={!compact && recipe.status !== 'approved'} aria-pressed={fav} aria-busy={pending}
      aria-label={compact ? `Save ${recipe.title} to favourites` : undefined} onClick={toggle}>
      <span className={burst && fav ? 'heart-fx save-burst' : 'heart-fx'}
        onAnimationEnd={(e) => { if (e.animationName === 'heart-flight') setBurst(false); }}>
        <Sprite name="heart" size={compact ? 18 : 20} outline={!fav} />
      </span>
      {!compact && (fav ? 'Saved' : 'Save')}
    </button>
  );
}

// Touch browsers can defer :active until after release. Clear the press as soon
// as the browser takes over a scroll, without delaying navigation or a swipe.
export function RecipeLink({ children, ...props }) {
  function press(event) {
    if (event.isPrimary && event.pointerType === 'touch') {
      event.currentTarget.toggleAttribute('data-pressed', event.type === 'pointerdown');
    }
  }
  return <Link {...props} onPointerDown={press} onPointerUp={press} onPointerCancel={press} onPointerLeave={press}>
    {children}
  </Link>;
}

export function RecipeCard({ recipe, match }) {
  const { reviews } = useStore();
  const rs = reviews.filter((r) => r.recipe === recipe.id);
  const effort = effortIndex(recipe);
  return (
    <article className="recipe-tile pixel">
      <RecipeLink to={`/recipe/${recipe.id}`} className="card">
        <div className="card-art" style={{ backgroundColor: recipe.colour }}>
          <RecipeArt recipe={recipe} size={84} />
        </div>
        <div className="card-body">
          <h3>{recipe.title}</h3>
          <div className="card-meta">
            <span><Sprite name={APPLIANCE[recipe.appliances[0]]?.sprite} size={16} /> {APPLIANCE[recipe.appliances[0]]?.name}</span>
            <span><Sprite name="clock" size={16} /> {recipe.prep + recipe.cook} min</span>
            <span>Rs {costPerServing(recipe)}</span>
          </div>
          {match && match.status !== 'ready' && (
            <div className="small missing-line">
              Need: <b>{match.missing.map((m) => INGREDIENTS.find((i) => i.id === m.id)?.name).join(', ')}</b>
            </div>
          )}
          <div className="card-foot">
            <EffortPill effort={effort} />
            <RatingPill value={avgRating(rs)} count={rs.length} />
          </div>
        </div>
      </RecipeLink>
      <SaveButton recipe={recipe} compact />
    </article>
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

export function ApplianceSummary({ selected, controls, expanded, onToggle }) {
  return (
    <button className="tool-summary" type="button" aria-expanded={expanded} aria-controls={controls} onClick={onToggle}>
      <Sprite name={selected[0]?.sprite || 'kettle'} size={34} />
      <span><b>Appliances</b><small>{selected.map((a) => a.name).join(', ') || 'None selected'}</small></span>
      <span className="btn sm white">{expanded ? 'Done' : 'Edit'}</span>
    </button>
  );
}

export function PhoneSections({ label, sections, current, onSelect }) {
  return (
    <div className="phone-switch" role="group" aria-label={label}>
      {sections.map(([key, name]) => (
        <button type="button" key={key} aria-pressed={key === current} onClick={() => onSelect(key)}>{name}</button>
      ))}
    </div>
  );
}

/** Searchable dropdown for ingredients (autocomplete). */
export function IngredientPicker({ onPick, exclude = [], placeholder = 'Search ingredients… e.g. egg, rice, chilli', allowAdd = true }) {
  const { catalog, requireLogin } = useStore();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [adding, setAdding] = useState(null);
  const ref = useRef(null);
  const t = q.trim().toLowerCase();
  const results = useMemo(() => {
    // Exact names come before partial names and broader category matches.
    const rank = (i) => {
      const name = i.name.toLowerCase();
      return name === t ? 0 : name.startsWith(t) ? 1 : name.includes(t) ? 2 : 3;
    };
    return INGREDIENTS.filter((i) => !i.always && !exclude.includes(i.id)
      && (!t || i.name.toLowerCase().includes(t) || i.cat.toLowerCase().includes(t)))
      .sort((a, b) => rank(a) - rank(b)).slice(0, 12);
  }, [t, exclude, catalog]);
  // Offer "add it" when what they typed isn't an existing ingredient.
  const canAdd = allowAdd && t.length >= 2 && !INGREDIENTS.some((i) => i.name.toLowerCase() === t);
  const options = canAdd ? [...results, { add: true }] : results;

  useEffect(() => {
    const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pick = (opt) => {
    setOpen(false);
    if (opt.add) {
      if (requireLogin('add an ingredient')) setAdding(q.trim());
      return;
    }
    if (window.matchMedia('(max-width: 760px)').matches) ref.current?.querySelector('input')?.blur();
    onPick(opt); setQ(''); setActive(0);
  };

  return (
    <div className="picker" ref={ref}>
      <input
        type="search" value={q} placeholder={placeholder} aria-label="Search ingredients"
        role="combobox" aria-expanded={open} aria-controls="ing-list" aria-autocomplete="list"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={(e) => {
          setOpen(true);
          if (window.matchMedia('(max-width: 760px)').matches && e.target.closest('.cook-page, .share-page')) {
            requestAnimationFrame(() => ref.current?.querySelector('input')?.scrollIntoView({ block: 'start' }));
          }
        }}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.max(0, Math.min(a + 1, options.length - 1))); setOpen(true); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && open && options[active]) { e.preventDefault(); pick(options[active]); }
          if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && options.length > 0 && (
        <ul className="picker-list" id="ing-list" role="listbox">
          {options.map((i, idx) => (i.add ? (
            <li key="add" role="option" aria-selected={idx === active} className="picker-add"
              onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setActive(idx)}>
              <Sprite name="basket" size={22} />
              <span>
                {results.length ? <>Can't find it? Add “{q.trim()}”</> : <>No “{q.trim()}” yet. Add it as a new ingredient</>}
                <span className="small muted picker-add-hint">Takes a few seconds. A moderator checks it later.</span>
              </span>
            </li>
          ) : (
            <li key={i.id} role="option" aria-selected={idx === active} onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setActive(idx)}>
              <Sprite name={i.sprite} size={24} /> {i.name}
              {i.status === 'new' && <span className="tag mint mini">new</span>}
              <span className="cat">{i.cat}</span>
            </li>
          )))}
        </ul>
      )}
      {adding !== null && (
        <NewIngredient initialName={adding} onClose={() => setAdding(null)} onAdded={(ing) => { onPick(ing); setQ(''); }} />
      )}
    </div>
  );
}
