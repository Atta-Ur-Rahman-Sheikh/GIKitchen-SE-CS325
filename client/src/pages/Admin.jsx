import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import ManageBadges from '../components/ManageBadges.jsx';
import { ConfirmDialog, LoginPrompt, Modal, RecipeArt, UserLink } from '../components/ui.jsx';
import { FOOD_SPRITES } from '../components/NewIngredient.jsx';
import { useStore } from '../state/store.jsx';
import { api } from '../lib/api.js';
import { INGREDIENTS, ING, SHOPS } from '../data/ingredients.js';
import { APPLIANCE, CATEGORIES, TAGS, UNITS } from '../data/meta.js';
import { daysAgo, packLabel } from '../lib/recipeMath.js';
import { QueueItem, ReportRow } from './Moderate.jsx';

const SHOP_SPRITES = ['shop', 'tea', 'bread', 'noodles', 'chips', 'apple', 'milk', 'pot', 'coin', 'kettle'];
const CHALLENGE_SPRITES = ['kettle', 'ricecooker', 'sandwichmaker', 'microwave', 'pan', 'noodles', 'egg', 'tea', 'chefhat', 'star', 'heart', 'sparkle'];

/** Loads a GET endpoint; reload() fetches again. */
function useFetch(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const request = ++sequence.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await api(path);
      if (request === sequence.current) setState({ data, error: '', loading: false });
    } catch (err) {
      if (request === sequence.current) setState({ data: null, error: err.message, loading: false });
    }
  }, [path]);
  useEffect(() => {
    load();
    return () => { sequence.current++; };
  }, [load]);
  return { ...state, reload: load };
}

function Loading({ error, onRetry }) {
  if (error) return <div className="auth-error" role="alert"><Sprite name="warning" size={20} /> {error} <button className="btn sm white" onClick={onRetry}>Try again</button></div>;
  return <p className="muted px"><Sprite name="kettle" size={22} className="bob" /> Loading…</p>;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const Err = ({ msg }) => (msg ? <span className="field-error">{msg}</span> : null);

// ---------- Overview ----------

function Tile({ label, value, sub, sprite, to }) {
  const body = (
    <>
      <Sprite name={sprite} size={30} />
      <div><b className="px tile-num">{value ?? '–'}</b><span className="tile-label">{label}</span>{sub && <small className="muted">{sub}</small>}</div>
    </>
  );
  return to ? <Link to={to} className="pixel panel tile link-tile">{body}</Link> : <div className="pixel panel tile">{body}</div>;
}

const shortDay = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** One metric over time as pixel columns; hover a column for its number. */
function ColumnChart({ series, label }) {
  const [hover, setHover] = useState(null);
  const [selected, setSelected] = useState(null);
  const max = Math.max(0, ...series.map((d) => d.n));
  const total = series.reduce((s, d) => s + d.n, 0);
  const index = hover ?? selected;
  const h = series[index];
  const average = (total / (series.length || 1)).toFixed(1);
  return (
    <figure className="col-chart" aria-label={`${label} per day`}>
      <div className="col-chart-head small">
        {h ? <span><b>{h.n}</b> on {shortDay(h.day)}</span> : label === 'Active people' ? <span><b>{average}</b> active per day</span> : <span><b>{total}</b> in {series.length} days</span>}
        <span className="muted">max {max}</span>
      </div>
      <div className="col-chart-plot" onMouseLeave={() => setHover(null)}>
        {series.map((d, i) => (
          <button type="button" key={d.day} className={`col ${index === i ? 'on' : ''}`} tabIndex={-1} onClick={() => setSelected(i)} onMouseEnter={() => setHover(i)}
            aria-label={`${shortDay(d.day)}: ${d.n}`}>
            <i style={{ height: `${(d.n / (max || 1)) * 100}%` }} />
          </button>
        ))}
      </div>
      <input className="admin-day" type="range" aria-label="Inspect day" min="0" max={series.length - 1}
        value={index ?? series.length - 1} aria-valuetext={h ? `${shortDay(h.day)}: ${h.n}` : 'Period summary'}
        onChange={(e) => setSelected(Number(e.target.value))} />
      {selected !== null && <button className="text-btn" onClick={() => setSelected(null)}>Show summary</button>}
      <div className="col-chart-axis small muted"><span>{shortDay(series[0]?.day)}</span><span>{shortDay(series[series.length - 1]?.day)}</span></div>
    </figure>
  );
}

/** Ranked horizontal bars, labelled directly. */
function BarList({ rows, empty = 'Nothing yet.' }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="small muted">{empty}</p>;
  return (
    <ul className="bar-list">
      {rows.map((r) => (
        <li key={r.key} title={`${r.label}: ${r.n}`}>
          <span className="bar-label">{r.sprite && <Sprite name={r.sprite} size={18} />} {r.label}</span>
          <span className="bar-track"><i style={{ width: `${(r.n / max) * 100}%` }} /></span>
          <b className="bar-n">{r.n}</b>
        </li>
      ))}
    </ul>
  );
}

const METRICS = [
  ['visits', 'Visits'], ['active', 'Active people'], ['signups', 'Sign-ups'], ['submitted', 'Recipes sent'], ['reviewed', 'Reviews'],
];

/** What needs a staff member's attention, biggest first. */
function TodoPanel({ t, stale }) {
  const { queue, reports, openFeedback } = useStore();
  const items = [
    ['clipboard', queue.length, 'recipes to review', '/admin?tab=queue'],
    ['flag', reports.filter((r) => r.status === 'open').length, 'reports to check', '/admin?tab=reports'],
    ['chat', openFeedback, 'bugs and ideas', '/admin?tab=feedback'],
    ['basket', t.newIngredients, 'new ingredients to check', '/admin?tab=ingredients&show=new'],
    ['coin', stale, 'prices over 30 days old', '#old-prices'],
  ].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  return (
    <section className="pixel panel admin-tasks">
      <h2>{items.length ? 'Needs attention' : 'All caught up'}</h2>
      {items.length > 0 && <div className="todo-list">
        {items.map(([sp, n, label, to]) => {
          const body = <><Sprite name={sp} size={22} /><b>{n}</b><span className="small">{label}</span></>;
          return to === '#old-prices'
            ? <button key={label} className="todo" onClick={() => document.getElementById('old-prices')?.focus()}>{body}</button>
            : <Link key={label} to={to} className="todo">{body}</Link>;
        })}
      </div>}
    </section>
  );
}

const PANELS = [['totals', 'Community totals'], ['activity', 'Daily activity'], ['rankings', 'Rankings & breakdowns']];
const DEFAULT_VIEW = { days: 30, metric: 'visits', totals: true, activity: true, rankings: true };

function readView(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    const view = { ...DEFAULT_VIEW };
    if ([7, 30, 90].includes(saved?.days)) view.days = saved.days;
    if (METRICS.some(([id]) => id === saved?.metric)) view.metric = saved.metric;
    for (const [id] of PANELS) view[id] = saved?.[id] !== false;
    return view;
  } catch { return DEFAULT_VIEW; }
}

function Overview() {
  const { me, isAdmin, notify, refresh } = useStore();
  const key = 'gikitchen:overview:' + me.id;
  const [view, setView] = useState(() => readView(key));
  const { days, metric } = view;
  const change = (patch) => {
    const next = { ...view, ...patch };
    setView(next);
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { notify('Preferences only apply until you leave this page.', 'warning', 'error'); }
  };
  const { data, error, loading, reload } = useFetch(`/admin/stats?days=${days}`);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = data.totals;
  return (
    <div className={`stack ${loading ? 'dim' : ''}`}>
      <div className="row between">
        <details className="dashboard-options">
          <summary className="btn sm white">Customize</summary>
          <div className="chips">
            {PANELS.map(([id, title]) => <label key={id}><input type="checkbox" checked={view[id]} onChange={() => change({ [id]: !view[id] })} /> {title}</label>)}
            <button className="btn sm white" onClick={() => change(DEFAULT_VIEW)}>Restore defaults</button>
          </div>
          <small>Saved for your account on this device.</small>
        </details>
        <button className="btn sm" disabled={loading} onClick={() => { refresh(); reload(); }}>{loading ? 'Updating…' : 'Refresh'}</button>
      </div>
      <TodoPanel t={t} stale={t.stalePrices ?? data.stalePrices.length} />
      {view.totals && <div className="tiles">
        <Tile sprite="people" label="People" to={isAdmin ? '/admin?tab=people' : undefined} value={t.users} sub={`${t.newUsers7} new in 7 days`} />
        <Tile sprite="chart" label="Active in 7 days" value={t.active7} sub={`${t.active30} in 30 days`} />
        <Tile sprite="eye" label="Visits in 7 days" value={t.visits7} />
        <Tile sprite="book" label="Published recipes" to="/admin?tab=recipes" value={t.published} sub={`${t.rejected} sent back`} />
        <Tile sprite="star" label="Reviews" value={t.reviews} sub={t.avgStars ? `avg ${t.avgStars} ★` : 'no ratings yet'} />
        <Tile sprite="plate" label="Cooked" value={t.cooked} sub={plural(t.favourites, 'save')} />
        <Tile sprite="question" label="Questions" value={t.questions} sub={`${t.unanswered} unanswered`} />
        <Tile sprite="basket" label="Ingredients" value={t.ingredients} sub={`${t.newIngredients} new to check`} to="/admin?tab=ingredients" />
        <Tile sprite="shop" label="Shops" value={t.shops} sub={`${t.prices} prices`} to="/admin?tab=shops" />
      </div>}

      {view.activity && <section className="pixel panel">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Activity</h2>
          <div className="row" style={{ gap: 6 }}>
            {[7, 30, 90].map((d) => <button key={d} className={`chip ${days === d ? 'on' : ''}`} aria-pressed={days === d} onClick={() => change({ days: d })}>{d} days</button>)}
          </div>
        </div>
        <div className="chips" style={{ margin: '10px 0' }} role="group" aria-label="Activity metric">
          {METRICS.map(([k, l]) => <button key={k} aria-pressed={metric === k} className={`chip ${metric === k ? 'on' : ''}`} onClick={() => change({ metric: k })}>{l}</button>)}
        </div>
        <ColumnChart key={metric + data.days} series={data[metric]} label={METRICS.find(([k]) => k === metric)[1]} />
      </section>}

      {view.rankings && <div className="admin-cols">
        <section className="pixel panel">
          <h2>Most cooked recipes</h2>
          {data.topRecipes.length === 0 ? <p className="small muted">No published recipes yet.</p> : (
            <table className="table compact rank-table">
              <thead><tr><th>Recipe</th><th title="Cooked">Cooked</th><th title="Saved">Saves</th><th>Stars</th></tr></thead>
              <tbody>{data.topRecipes.map((r) => (
                <tr key={r.id}>
                  <td><Link to={`/recipe/${r.id}`} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><Sprite name={r.sprite} size={20} /> {r.title}</Link></td>
                  <td>{r.cooked}</td><td>{r.favourites}</td><td>{r.stars ? `${r.stars} (${r.reviews})` : '–'}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </section>
        <section className="pixel panel">
          <h2>Top contributors</h2>
          {!data.contributors.some((u) => u.recipes + u.reviews + u.answers + u.ingredients) && <p className="small muted">No one yet.</p>}
          <ul className="plain-list">
            {data.contributors.filter((u) => u.recipes + u.reviews + u.answers + u.ingredients).map((u) => (
              <li key={u.id} className="row" style={{ gap: 8 }}>
                <span className="avatar" style={{ width: 30, height: 30, background: u.colour }}><Sprite name={u.sprite} size={20} /></span>
                <Link to={`/u/${u.handle}`} className="px user-link">{u.name}</Link>
                <span className="small muted">{plural(u.recipes, 'recipe')} · {plural(u.reviews, 'review')} · {plural(u.answers, 'answer')} · {plural(u.ingredients, 'ingredient')}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="pixel panel">
          <h2>Most used ingredients</h2>
          <BarList rows={data.topIngredients.map((i) => ({ key: i.id, label: i.name, sprite: i.sprite, n: i.recipes }))} />
          <p className="small muted">Number of recipes using each one.</p>
        </section>
        <section className="pixel panel">
          <h2>Ratings</h2>
          <BarList rows={[5, 4, 3, 2, 1].map((s) => ({ key: s, label: `${s} ★`, n: data.ratings.find((r) => r.stars === s)?.n || 0 }))} />
        </section>
        <section className="pixel panel">
          <h2>Appliances people own</h2>
          <BarList rows={data.appliances.map((a) => ({ key: a.id, label: APPLIANCE[a.id]?.name || a.id, sprite: APPLIANCE[a.id]?.sprite, n: a.n }))} />
        </section>
        <section className="pixel panel">
          <h2>People by hostel</h2>
          <BarList rows={data.hostels.map((h) => ({ key: h.name, label: h.name, n: h.n }))} />
        </section>
      </div>}

      <section id="old-prices" tabIndex={-1} className="pixel panel">
        <div className="row between"><h2 style={{ margin: 0 }}>Price checks</h2>{data.stalePrices.length > 0 && <span className="small muted">Oldest {data.stalePrices.length} shown</span>}<Link to="/admin?tab=shops" className="btn sm white">Update prices</Link></div>
        {data.stalePrices.length === 0 ? <p className="small muted">All prices were checked in the last 30 days.</p> : (
          <div className="chips stale-links" style={{ marginTop: 10 }}>
            {data.stalePrices.map((p) => (
              <Link key={`${p.ingredient}-${p.shop}`} to={`/admin?tab=shops&shop=${encodeURIComponent(p.shop)}&q=${encodeURIComponent(ING[p.ingredient]?.name || '')}`} className="chip small" title="Open in Shops & prices">
                {ING[p.ingredient]?.name || p.ingredient} @ {SHOPS.find((s) => s.id === p.shop)?.name || p.shop} · {p.age} days
              </Link>
            ))}
          </div>
        )}
      </section>

      {data.newIngredients.length > 0 && (
        <section className="pixel panel">
          <div className="row between"><h2 style={{ margin: 0 }}>Ingredients added by students</h2><Link to="/admin?tab=ingredients&show=new" className="btn sm white">Check them</Link></div>
          <ul className="plain-list small" style={{ marginTop: 10 }}>
            {data.newIngredients.map((i) => <li key={i.id}><b>{i.name}</b> by <UserLink userId={i.addedBy} /> · {daysAgo(i.created)} · in {plural(i.recipes, 'recipe')}</li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

// ---------- Queue & reports ----------

function Queue() {
  const { queue } = useStore();
  if (!queue.length) return <div className="empty pixel"><Sprite name="check" size={60} /><p className="muted">All caught up.</p></div>;
  return <div className="stack">{queue.map((r) => <QueueItem key={r.id} r={r} />)}</div>;
}

function Reports() {
  const { reports } = useStore();
  const [showDone, setShowDone] = useState(false);
  const open = reports.filter((r) => r.status === 'open');
  const shown = showDone ? reports : open;
  return (
    <section>
      {reports.length > open.length && <p><button className="btn sm white" onClick={() => setShowDone((v) => !v)}>{showDone ? 'Hide handled' : 'Show handled'}</button></p>}
      {shown.length === 0 ? <div className="empty pixel"><Sprite name="check" size={60} /><p className="muted">No open reports.</p></div> : (
        <div className="table-wrap">
          <table className="table pixel-flat">
            <thead><tr><th>Type</th><th>Item</th><th>Details</th><th /></tr></thead>
            <tbody>{shown.map((rp) => <ReportRow key={rp.id} rp={rp} />)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------- Feedback ----------

const FB_KIND = { bug: ['Bug', 'pink', 'bug'], idea: ['Idea', 'mint', 'bulb'], other: ['Other', '', 'chat'] };

function FeedbackItem({ f, onChanged }) {
  const { notify } = useStore();
  const [note, setNote] = useState(f.note || '');
  const [busy, setBusy] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [kindLabel, kindCls, sprite] = FB_KIND[f.kind] || FB_KIND.other;
  const run = async (key, opts, msg) => {
    setBusy(key);
    try { await api(`/feedback/${f.id}`, opts); notify(msg, 'check'); await onChanged(); } catch (err) { notify(err.message, 'warning', 'error'); } finally { setBusy(''); }
  };
  return (
    <article className={`pixel panel feedback-item ${f.status === 'done' ? 'done' : ''}`}>
      <Sprite name={sprite} size={32} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row" style={{ gap: 8 }}>
          <span className={`tag ${kindCls}`}>{kindLabel}</span>
          {f.status === 'done' && <span className="tag">done</span>}
          <span className="small muted">{f.user ? <UserLink userId={f.user} /> : 'a guest'} · {daysAgo(f.date)}{f.page ? <> · on <Link to={f.page}>{f.page}</Link></> : ''}</span>
        </div>
        <p>{f.text}</p>
        {f.contact && <div className="small"><b>Reply to:</b> {f.contact}</div>}
        {f.device && <details className="small muted"><summary>Browser</summary>{f.device}</details>}
        <div className="row" style={{ marginTop: 8, gap: 6, width: '100%' }}>
          <input type="text" disabled={!!busy} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Team note, e.g. fixed in the next update" aria-label="Team note" style={{ flex: 1, minWidth: 180, padding: '5px 10px' }} />
          {note !== (f.note || '') && <button type="button" className="btn sm white" disabled={!!busy} onClick={() => run('note', { method: 'PATCH', body: { note } }, 'Note saved')}>Save note</button>}
          {f.status === 'open'
            ? <button type="button" className="btn sm green" disabled={!!busy} onClick={() => run('done', { method: 'PATCH', body: { status: 'done', note } }, 'Marked as done')}>{busy === 'done' ? '…' : 'Mark done'}</button>
            : <button type="button" className="btn sm white" disabled={!!busy} onClick={() => run('open', { method: 'PATCH', body: { status: 'open', note } }, 'Reopened')}>Reopen</button>}
          <button type="button" className="btn sm white danger" disabled={!!busy} onClick={() => setConfirmDel(true)} aria-label="Delete note"><Sprite name="trash" size={14} /></button>
        </div>
      </div>
      {confirmDel && (
        <ConfirmDialog title="Delete this note?" busy={busy === 'del'} onCancel={() => setConfirmDel(false)}
          onConfirm={() => run('del', { method: 'DELETE' }, 'Deleted')}>
          <p>Use this for spam. For anything real, "Mark done" keeps a record.</p>
        </ConfirmDialog>
      )}
    </article>
  );
}

function Feedback() {
  const { refresh } = useStore();
  const { data, error, reload } = useFetch('/feedback');
  const [show, setShow] = useState('open');
  const [kind, setKind] = useState('');
  if (!data) return <Loading error={error} onRetry={reload} />;
  const all = data.feedback;
  const list = all.filter((f) => (show === 'all' || f.status === show) && (!kind || f.kind === kind));
  const onChanged = async () => { await reload(); refresh(); };
  return (
    <div className="stack">
      <div className="row between feedback-filters">
        <div className="chips" role="group" aria-label="Feedback status">
          {[['open', `Open (${all.filter((f) => f.status === 'open').length})`], ['done', 'Done'], ['all', `All (${all.length})`]].map(([k, l]) => (
            <button key={k} className={`chip ${show === k ? 'on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Feedback type">
          {[['', 'Any kind'], ['bug', 'Bugs'], ['idea', 'Ideas'], ['other', 'Other']].map(([k, l]) => (
            <button key={k} className={`chip ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
      </div>
      {list.length === 0
        ? <div className="empty pixel"><Sprite name="check" size={60} /><p className="muted">{show === 'open' ? 'Nothing open. Nice.' : 'Nothing here.'}</p></div>
        : list.map((f) => <FeedbackItem key={`${f.id}-${f.status}-${f.note}`} f={f} onChanged={onChanged} />)}
    </div>
  );
}

// ---------- Recipes ----------

const STATUS = { approved: ['Published', 'mint'], pending: ['Waiting', 'butter'], rejected: ['Sent back', 'pink'] };

function Recipes() {
  const { userOf, staff, deleteRecipe, notify } = useStore();
  const { data, error, reload } = useFetch('/admin/recipes');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [takeDown, setTakeDown] = useState(null);
  const [reason, setReason] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState('');
  if (!data) return <Loading error={error} onRetry={reload} />;

  const list = data.recipes.filter((r) => (!status || r.status === status)
    && (!q || `${r.title} ${userOf(r.author).name} ${userOf(r.author).handle}`.toLowerCase().includes(q.trim().toLowerCase())));
  const run = async (key, fn, msg) => {
    setBusy(key);
    try { await fn(); notify(msg, 'check'); await reload(); return true; } catch (err) { notify(err.message, 'warning', 'error'); return false; } finally { setBusy(''); }
  };
  const moderate = (r, st, why = '') => staff(`/recipes/${encodeURIComponent(r.id)}/moderation`, { method: 'PATCH', body: { status: st, reason: why } });

  return (
    <section className="pixel panel">
      <div className="row staff-filters">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or author…" aria-label="Search recipes" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status ({data.recipes.length})</option>
          {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l} ({data.recipes.filter((r) => r.status === k).length})</option>)}
        </select>
      </div>
      <div className="table-wrap">
        <table className="table compact">
          <thead><tr><th>Recipe</th><th>Status</th><th>Numbers</th><th /></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                    <span className="mini-art" style={{ backgroundColor: r.colour }}><RecipeArt recipe={r} size={26} /></span>
                    <span><Link to={`/recipe/${r.id}`}><b>{r.title}</b></Link><br /><span className="small muted"><UserLink userId={r.author} /> · {daysAgo(r.created)}{r.edited ? ' · edited' : ''}</span></span>
                  </span>
                </td>
                <td><span className={`tag ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span>{r.reason && <div className="small muted" style={{ maxWidth: 220 }}>{r.reason}</div>}</td>
                <td className="small">{r.cooked} cooked · {plural(r.favourites, 'save')}<br />{r.stars ? `${r.stars} ★ (${r.reviews})` : 'no reviews'}</td>
                <td className="actions">
                  <Link className="btn sm white" to={`/recipe/${r.id}/edit`}>Edit</Link>
                  {r.status !== 'approved' && <button className="btn sm green" disabled={!!busy} onClick={() => run(r.id, () => moderate(r, 'approved'), 'Published')}>Publish</button>}
                  {r.status === 'approved' && <button className="btn sm white" disabled={!!busy} onClick={() => { setTakeDown(r); setReason(''); }}>Take down</button>}
                  <button className="btn sm white danger" disabled={!!busy} onClick={() => setToDelete(r)} aria-label={`Delete ${r.title}`}><Sprite name="trash" size={14} /></button>
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={4} className="muted small">No recipes match.</td></tr>}
          </tbody>
        </table>
      </div>
      {takeDown && (
        <Modal busy={!!busy} label="Take down recipe" onClose={() => setTakeDown(null)}>
          <h2>Take down "{takeDown.title}"?</h2>
          <p className="small muted">It's hidden from everyone except the author, who sees your note and can edit and resend it.</p>
          <label className="field"><span>What needs fixing</span>
            <textarea value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The water amount in step 2 is wrong." />
          </label>
          <div className="dialog-actions">
            <button className="btn white" disabled={!!busy} onClick={() => setTakeDown(null)}>Cancel</button>
            <button className="btn critical" disabled={!reason.trim() || !!busy}
              onClick={async () => { if (await run(takeDown.id, () => moderate(takeDown, 'rejected', reason.trim()), 'Taken down and sent to the author')) setTakeDown(null); }}>
              {busy ? 'Working…' : 'Take down'}
            </button>
          </div>
        </Modal>
      )}
      {toDelete && (
        <ConfirmDialog title="Delete this recipe?" busy={!!busy} onCancel={() => !busy && setToDelete(null)}
          onConfirm={async () => { if (await run(toDelete.id, () => deleteRecipe(toDelete.id), `Deleted "${toDelete.title}"`)) setToDelete(null); }}>
          <p><b>{toDelete.title}</b> and its reviews, questions and photos are removed. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

// ---------- Ingredients ----------

const blank = (v) => (v == null ? '' : String(v));
const numOrNull = (v) => (v === '' ? null : Number(v));

function IngredientEditor({ ing, onClose }) {
  const { staff, notify } = useStore();
  const [f, setF] = useState({
    name: ing.name, category: ing.cat, unit: ing.unit, sprite: ing.sprite, grams: blank(ing.grams),
    packQty: blank(ing.pack?.qty), packPrice: blank(ing.pack?.price),
    kcal: blank(ing.n?.kcal), protein: blank(ing.n?.protein), carbs: blank(ing.n?.carbs), fat: blank(ing.n?.fat),
    always: !!ing.always,
  });
  const [err, setErr] = useState({ msg: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => {
    const value = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setF((p) => ({ ...p, [k]: value }));
    setErr((prev) => ({ msg: '', fields: { ...prev.fields, [k]: '' } }));
  };
  const alertRef = useRef(null);
  useEffect(() => {
    if (err.msg) alertRef.current?.scrollIntoView({ block: 'nearest' });
  }, [err]);
  const fixedGrams = UNITS.find((u) => u.id === f.unit)?.grams;

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    const fields = {};
    if (!fixedGrams && !(Number(f.grams) > 0)) fields.grams = 'Enter a weight above 0.';
    if (!(Number(f.packQty) > 0)) fields.packQty = 'Enter a pack size above 0.';
    if (f.kcal === '' && [f.carbs, f.fat, f.protein].some((v) => v !== '')) {
      fields.kcal = 'Include calories or clear all nutrition fields.';
    }
    if (Object.keys(fields).length) {
      setErr({ msg: Object.values(fields)[0], fields });
      return;
    }
    setBusy(true);
    try {
      await staff(`/catalog/ingredients/${encodeURIComponent(ing.id)}`, {
        method: 'PATCH',
        body: {
          name: f.name.trim(), category: f.category, unit: f.unit, sprite: f.sprite, always: f.always,
          ...(fixedGrams ? {} : { grams: Number(f.grams) }),
          packQty: Number(f.packQty), packPrice: numOrNull(f.packPrice),
          kcal: numOrNull(f.kcal), protein: numOrNull(f.protein), carbs: numOrNull(f.carbs), fat: numOrNull(f.fat),
        },
      });
      notify(`Saved ${f.name.trim()}`, 'check');
      onClose();
    } catch (ex) { setErr({ msg: ex.message, fields: ex.fields || {} }); setBusy(false); }
  };
  const F = (k) => err.fields[k];

  return (
    <Modal label={`Edit ${ing.name}`} onClose={onClose} busy={busy}>
      <h2 className="ingredient-heading">Edit ingredient</h2>
      {err.msg && <div ref={alertRef} className="auth-error" role="alert"><Sprite name="warning" size={20} /> {err.msg}</div>}
      <form onSubmit={save} noValidate>
        <div className="grid two-fields">
          <label className="field"><span>Name</span><input type="text" maxLength={40} value={f.name} onChange={set('name')} className={F('name') ? 'invalid' : undefined} /><Err msg={F('name')} /></label>
          <label className="field"><span>Category</span>
            <select value={f.category} onChange={set('category')}>{[...new Set([...CATEGORIES, f.category])].map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        </div>
        <div className="grid three-fields">
          <label className="field"><span>Measured in</span><select value={f.unit} onChange={set('unit')}>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label className="field"><span>Grams per {UNITS.find((u) => u.id === f.unit)?.name || f.unit}</span>
            <input type="number" min="0" step="any" value={fixedGrams ? fixedGrams : f.grams} disabled={!!fixedGrams} onChange={set('grams')} /><Err msg={F('grams')} />
          </label>
          <label className="field"><span>Base price (Rs)</span><input type="number" min="0" value={f.packPrice} onChange={set('packPrice')} placeholder="unknown" /><Err msg={F('packPrice')} /></label>
        </div>
        <div className="grid three-fields">
          <label className="field"><span>Units per pack</span><input type="number" min="0" step="any" value={f.packQty} onChange={set('packQty')} /><Err msg={F('packQty')} /></label>
          <label className="field row" style={{ alignItems: 'center', gap: 8, marginTop: 22 }}><input type="checkbox" checked={f.always} onChange={set('always')} /> <span>Everyone has it (water, salt)</span></label>
        </div>
        <fieldset className="field soft-fieldset">
          <legend>Nutrition per 100 g <small className="muted">(leave empty if unknown)</small></legend>
          <div className="grid four-fields">
            {[['kcal', 'Calories'], ['protein', 'Protein g'], ['carbs', 'Carbs g'], ['fat', 'Fat g']].map(([k, l]) => (
              <label key={k} className="field"><span>{l}</span><input type="number" min="0" step="any" value={f[k]} onChange={set(k)} /><Err msg={F(k)} /></label>
            ))}
          </div>
        </fieldset>
        <div className="field"><span>Icon</span>
          <div className="icon-grid icon-grid-sm" role="radiogroup" aria-label="Icon">
            {FOOD_SPRITES.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={f.sprite === n} aria-label={n} className={`icon-btn ${f.sprite === n ? 'on' : ''}`} onClick={() => set('sprite')(n)}>
                <Sprite name={n} size={22} />
              </button>
            ))}
          </div>
        </div>
        <div className="dialog-actions">
          <button type="button" className="btn white" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="btn red" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function MergeDialog({ ing, onClose }) {
  const { staff, notify } = useStore();
  const [into, setInto] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const options = INGREDIENTS.filter((i) => i.id !== ing.id);
  return (
    <Modal label={`Merge ${ing.name}`} onClose={onClose} busy={busy}>
      <h2>Merge "{ing.name}"</h2>
      <p className="small muted">Use this for duplicates. Recipes, pantries and prices move to the ingredient you pick, then "{ing.name}" is removed.</p>
      <label className="field"><span>Keep this one</span>
        <select value={into} onChange={(e) => { setInto(e.target.value); setErr(''); }}>
          <option value="">Choose…</option>
          {options.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.cat})</option>)}
        </select>
        <Err msg={err} />
      </label>
      <div className="dialog-actions">
        <button className="btn white" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="btn red" disabled={!into || busy} onClick={async () => {
          setBusy(true);
          try {
            await staff(`/catalog/ingredients/${encodeURIComponent(ing.id)}/merge`, { method: 'POST', body: { into } });
            notify(`Merged into ${ING[into]?.name || into}`, 'check');
            onClose();
          } catch (ex) { setErr(ex.message); setBusy(false); }
        }}>{busy ? 'Merging…' : 'Merge'}</button>
      </div>
    </Modal>
  );
}

function Ingredients() {
  const { staff, notify, userOf, catalog } = useStore();
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [show, setShow] = useState(params.get('show') === 'new' ? 'new' : '');
  const [editing, setEditing] = useState(null);
  const [merging, setMerging] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState('');
  const list = useMemo(() => INGREDIENTS.filter((i) => (!show || (show === 'new' ? i.status === 'new' : show === 'nonut' ? !i.n : i.pack?.price == null))
    && (!q || `${i.name} ${i.cat}`.toLowerCase().includes(q.trim().toLowerCase()))), [q, show, catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = { new: INGREDIENTS.filter((i) => i.status === 'new').length, nonut: INGREDIENTS.filter((i) => !i.n).length, noprice: INGREDIENTS.filter((i) => i.pack?.price == null).length };

  const approve = async (i) => {
    setBusy(i.id);
    try { await staff(`/catalog/ingredients/${encodeURIComponent(i.id)}/approve`, { method: 'POST' }); notify(`${i.name} checked`, 'check'); } catch (err) { notify(err.message, 'warning', 'error'); } finally { setBusy(''); }
  };

  return (
    <section className="pixel panel">
      <div className="row staff-filters">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ingredients…" aria-label="Search ingredients" />
        <div className="chips">
          {[['', `All (${INGREDIENTS.length})`], ['new', `New (${counts.new})`], ['nonut', `No nutrition (${counts.nonut})`], ['noprice', `No base price (${counts.noprice})`]].map(([k, l]) => (
            <button key={k} className={`chip ${show === k ? 'on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="table compact">
          <thead><tr><th>Ingredient</th><th>Unit</th><th>Base price</th><th>kcal/100g</th><th>Shops</th><th /></tr></thead>
          <tbody>
            {list.map((i) => (
              <tr key={i.id}>
                <td>
                  <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><Sprite name={i.sprite} size={24} /> <b>{i.name}</b>
                    {i.status === 'new' && <span className="tag mint mini">new</span>}{i.always && <span className="tag mini">always</span>}</span>
                  <span className="small muted">{i.cat}{i.addedBy ? ` · added by ${userOf(i.addedBy).name}` : ''}</span>
                </td>
                <td data-label="Unit" className="small">{i.unit}{i.unit !== 'g' && i.unit !== 'ml' ? ` (${i.grams} g)` : ''}</td>
                <td data-label="Base price" className="small">{i.pack?.price != null ? `Rs ${i.pack.price}${i.pack.qty > 1 ? ` / ${i.pack.qty}` : ''}` : <span className="muted">unknown</span>}</td>
                <td data-label="kcal/100g" className="small">{i.n ? i.n.kcal : <span className="muted">–</span>}</td>
                <td data-label="Shops" className="small">{i.at.length}</td>
                <td className="actions">
                  {i.status === 'new' && <button className="btn sm green" disabled={busy === i.id} onClick={() => approve(i)}>Looks good</button>}
                  <button className="btn sm white" onClick={() => setEditing(i)}>Edit</button>
                  <button className="btn sm white" onClick={() => setMerging(i)}>Merge</button>
                  <button className="btn sm white danger" onClick={() => setToDelete(i)} aria-label={`Delete ${i.name}`}><Sprite name="trash" size={14} /></button>
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={6} className="muted small">Nothing here.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <IngredientEditor ing={editing} onClose={() => setEditing(null)} />}
      {merging && <MergeDialog ing={merging} onClose={() => setMerging(null)} />}
      {toDelete && (
        <ConfirmDialog title={`Delete ${toDelete.name}?`} busy={busy === 'del'} onCancel={() => busy !== 'del' && setToDelete(null)}
          onConfirm={async () => {
            setBusy('del');
            try { await staff(`/catalog/ingredients/${encodeURIComponent(toDelete.id)}`, { method: 'DELETE' }); notify(`Deleted ${toDelete.name}`, 'trash'); setToDelete(null); } catch (err) { notify(err.message, 'warning', 'error'); setToDelete(null); } finally { setBusy(''); }
          }}>
          <p>It's removed from pantries and shop prices. If a recipe uses it, merge it instead.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}

// ---------- Shops & prices ----------

function ShopEditor({ shop, onClose }) {
  const { staff, notify } = useStore();
  const [f, setF] = useState({ name: shop?.name || '', where: shop?.where || '', hours: shop?.hours || '', sprite: shop?.sprite || 'shop', active: shop ? shop.active !== false : true });
  const [err, setErr] = useState({ msg: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await staff(shop ? `/catalog/shops/${encodeURIComponent(shop.id)}` : '/catalog/shops', { method: shop ? 'PATCH' : 'POST', body: { ...f, name: f.name.trim() } });
      notify(shop ? 'Shop saved' : 'Shop added', 'shop');
      onClose();
    } catch (ex) { setErr({ msg: ex.message, fields: ex.fields || {} }); setBusy(false); }
  };
  return (
    <Modal label={shop ? `Edit ${shop.name}` : 'Add a shop'} onClose={onClose} busy={busy}>
      <h2>{shop ? 'Edit shop' : 'Add a shop'}</h2>
      {err.msg && <div className="auth-error" role="alert"><Sprite name="warning" size={20} /> {err.msg}</div>}
      <form onSubmit={save} noValidate>
        <label className="field"><span>Name</span><input type="text" maxLength={40} value={f.name} onChange={set('name')} data-initial-focus className={err.fields.name ? 'invalid' : undefined} /><Err msg={err.fields.name} /></label>
        <div className="grid two-fields">
          <label className="field"><span>Where</span><input type="text" maxLength={80} value={f.where} onChange={set('where')} placeholder="e.g. Next to Hostel 6" /></label>
          <label className="field"><span>Hours</span><input type="text" maxLength={40} value={f.hours} onChange={set('hours')} placeholder="e.g. 9am – 1am" /></label>
        </div>
        <div className="field"><span>Icon</span>
          <div className="chips">{SHOP_SPRITES.map((n) => (
            <button key={n} type="button" className={`icon-btn ${f.sprite === n ? 'on' : ''}`} aria-pressed={f.sprite === n} aria-label={n} onClick={() => set('sprite')(n)}><Sprite name={n} size={24} /></button>
          ))}</div>
        </div>
        <label className="row small" style={{ gap: 8, margin: '6px 0 14px' }}><input type="checkbox" checked={f.active} onChange={set('active')} /> Open (closed shops are hidden from students)</label>
        <div className="dialog-actions">
          <button type="button" className="btn white" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="btn red" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function PriceRow({ ing, shop, current, onRemove }) {
  const { staff, notify } = useStore();
  const [price, setPrice] = useState(blank(current?.price));
  const [inStock, setInStock] = useState(current ? current.inStock : true);
  const [busy, setBusy] = useState(false);
  const invalid = price !== '' && (!Number.isInteger(Number(price)) || Number(price) < 0 || Number(price) > 100000);
  const dirty = price !== blank(current?.price) || inStock !== (current ? current.inStock : true);
  const run = async (opts, msg) => {
    setBusy(true);
    try { await staff(...opts); notify(msg, 'coin'); } catch (err) { notify(err.message, 'warning', 'error'); } finally { setBusy(false); }
  };
  return (
    <tr>
      <td><span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><Sprite name={ing.sprite} size={22} /> {ing.name}</span><small className="muted">{packLabel(ing) || ing.unit}</small></td>
      <td data-label="Rs"><input type="number" min="0" max="100000" step="1" disabled={busy} aria-invalid={invalid} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} aria-label={`Price of ${ing.name}`} placeholder="–" style={{ width: 90, padding: '4px 8px' }} />{invalid && <Err msg="Use whole rupees from 0 to 100,000." />}</td>
      <td><label className="row small" style={{ gap: 4 }}><input type="checkbox" disabled={busy} checked={inStock} onChange={(e) => setInStock(e.target.checked)} /> in stock</label></td>
      <td data-label="Checked" className="small muted">{current ? daysAgo(current.confirmed) : 'never'}</td>
      <td className="actions">
        <button className="btn sm green" disabled={busy || invalid || price === '' || (!dirty && !!current)}
          onClick={() => run(['/catalog/prices', { method: 'PUT', body: { ingredient: ing.id, shop: shop.id, price: Number(price), inStock } }], `${ing.name} at ${shop.name}: Rs ${price}`)}>
          {current && !dirty ? 'Saved' : 'Save'}
        </button>
        {current && !dirty && <button className="btn sm white" disabled={busy} title="Mark as checked today" onClick={() => run(['/catalog/prices', { method: 'PUT', body: { ingredient: ing.id, shop: shop.id, price: current.price, inStock: current.inStock } }], 'Marked as checked today')}>Still right</button>}
        {current && <button className="btn sm white danger" disabled={busy} aria-label={`Remove ${ing.name} from ${shop.name}`} onClick={() => onRemove({ ing, shop })}><Sprite name="trash" size={14} /></button>}
      </td>
    </tr>
  );
}

function Shops() {
  const { isAdmin, staff, notify, catalog } = useStore();
  const shops = catalog?.shops || [];
  const [editing, setEditing] = useState(null); // shop or 'new'
  const [toDelete, setToDelete] = useState(null);
  const [params] = useSearchParams();
  const [shopId, setShopId] = useState(params.get('shop') || shops[0]?.id || '');
  const [q, setQ] = useState(params.get('q') || '');
  const [remove, setRemove] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [updatingShop, setUpdatingShop] = useState(false);
  const removePrice = async () => {
    if (removing) return;
    setRemoving(true);
    try {
      await staff(`/catalog/prices/${encodeURIComponent(remove.ing.id)}/${encodeURIComponent(remove.shop.id)}`, { method: 'DELETE' });
      notify('Price removed', 'coin');
      setRemove(null);
    } catch (err) { notify(err.message, 'warning', 'error'); }
    finally { setRemoving(false); }
  };
  const [onlyListed, setOnlyListed] = useState(true);
  const shop = shops.find((s) => s.id === shopId) || shops[0];
  const pricePanel = useRef(null);
  const openPrices = (id) => {
    setShopId(id);
    setQ('');
    setOnlyListed(true);
    pricePanel.current?.focus();
    pricePanel.current?.scrollIntoView({ block: 'start' });
  };
  const prices = Object.fromEntries((catalog?.prices || []).filter((p) => p.shop === shop?.id).map((p) => [p.ingredient, p]));
  const rows = INGREDIENTS.filter((i) => !i.always && (!onlyListed || prices[i.id]) && (!q || i.name.toLowerCase().includes(q.trim().toLowerCase())));

  const move = async (idx, dir) => {
    if (updatingShop) return;
    setUpdatingShop(true);
    const ids = shops.map((s) => s.id);
    [ids[idx], ids[idx + dir]] = [ids[idx + dir], ids[idx]];
    try { await staff('/catalog/shops/order', { method: 'PUT', body: { ids } }); } catch (err) { notify(err.message, 'warning', 'error'); } finally { setUpdatingShop(false); }
  };

  return (
    <div className="stack">
      <section className="pixel panel">
        <div className="row between"><h2 style={{ margin: 0 }}>Shops</h2>{isAdmin && <button className="btn sm" onClick={() => setEditing('new')}>+ Add shop</button>}</div>
        <ul className="plain-list shop-admin">
          {shops.map((s, idx) => (
            <li key={s.id} className={`row ${s.active === false ? 'closed' : ''}`}>
              <Sprite name={s.sprite} size={30} />
              <div className="grow"><b className="px">{s.name}</b> {s.active === false && <span className="tag pink mini">closed</span>}<div className="small muted">{[s.where, s.hours].filter(Boolean).join(' · ') || 'No details'}</div></div>
              <div className="shop-controls">
                <button className="btn sm white" onClick={() => openPrices(s.id)} aria-label={`Prices at ${s.name}`}>
                  {plural((catalog?.prices || []).filter((p) => p.shop === s.id).length, 'price')}
                </button>
                {isAdmin && (
                  <span className="actions">
                    <button className="btn sm white" disabled={updatingShop || idx === 0} onClick={() => move(idx, -1)} aria-label={`Move ${s.name} up`}>↑</button>
                    <button className="btn sm white" disabled={updatingShop || idx === shops.length - 1} onClick={() => move(idx, 1)} aria-label={`Move ${s.name} down`}>↓</button>
                    <button className="btn sm white" onClick={() => setEditing(s)}>Edit</button>
                    <button className="btn sm white danger" disabled={updatingShop} onClick={() => setToDelete(s)} aria-label={`Delete ${s.name}`}><Sprite name="trash" size={14} /></button>
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
        {!isAdmin && <p className="small muted">Only admins can add or change shops. You can still update prices below.</p>}
      </section>

      {shop && (
        <section className="pixel panel price-panel" ref={pricePanel} tabIndex={-1}>
          <h2>Prices</h2>
          <div className="row staff-filters">
            <select value={shop.id} onChange={(e) => setShopId(e.target.value)} aria-label="Shop">{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find ingredient…" aria-label="Find ingredient" />
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={onlyListed} onChange={(e) => setOnlyListed(e.target.checked)} /> Only what this shop sells</label>
          </div>
          <div className="table-wrap">
            <table className="table compact">
              <thead><tr><th>Ingredient</th><th>Price (Rs)</th><th>Stock</th><th>Checked</th><th /></tr></thead>
              <tbody>
                {rows.map((i) => <PriceRow onRemove={setRemove} key={`${shop.id}-${i.id}-${prices[i.id]?.price}-${prices[i.id]?.confirmed}-${prices[i.id]?.inStock}`} ing={i} shop={shop} current={prices[i.id]} />)}
                {!rows.length && <tr><td colSpan={5} className="small muted">{q.trim() ? 'No matching ingredients.' : 'No prices listed.'} {onlyListed && <button className="btn sm" onClick={() => setOnlyListed(false)}>Include unlisted ingredients</button>}</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {remove && <ConfirmDialog title="Remove this price?" confirmLabel="Remove" busy={removing} onConfirm={removePrice} onCancel={() => setRemove(null)}>
        <p>{remove.ing.name} will no longer be listed at {remove.shop.name}.</p>
      </ConfirmDialog>}
      {editing && <ShopEditor shop={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {toDelete && (
        <ConfirmDialog title={`Delete ${toDelete.name}?`} busy={updatingShop} onCancel={() => setToDelete(null)}
          onConfirm={async () => {
            if (updatingShop) return;
            setUpdatingShop(true);
            try { await staff(`/catalog/shops/${encodeURIComponent(toDelete.id)}`, { method: 'DELETE' }); notify(`Deleted ${toDelete.name}`, 'trash'); } catch (err) { notify(err.message, 'warning', 'error'); }
            setUpdatingShop(false);
            setToDelete(null);
          }}>
          <p>Its prices go with it. If it's only closed for now, edit it and untick "Open" instead.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

// ---------- People ----------

const ROLE_TAG = { admin: 'butter', moderator: 'mint', student: '' };

function People() {
  const { me, notify, refresh } = useStore();
  const { data, error, reload } = useFetch('/admin/users');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [temp, setTemp] = useState(null);
  const [copied, setCopied] = useState('');
  const [confirm, setConfirm] = useState(null); // { kind, user }
  const [busy, setBusy] = useState('');
  if (!data) return <Loading error={error} onRetry={reload} />;
  const list = data.users.filter((u) => (!role || (role === 'suspended' ? u.suspended : u.role === role))
    && (!q || `${u.name} ${u.handle} ${u.email} ${u.hostel || ''}`.toLowerCase().includes(q.trim().toLowerCase())));

  const run = async (key, fn, msg) => {
    setBusy(key);
    try { const res = await fn(); if (msg) notify(msg, 'check'); await Promise.all([reload(), refresh()]); return res; } catch (err) { notify(err.message, 'warning', 'error'); return null; } finally { setBusy(''); }
  };
  const patch = (u, body, msg) => run(u.id, () => api(`/admin/users/${u.id}`, { method: 'PATCH', body }), msg);

  return (
    <section className="pixel panel">
      <div className="row staff-filters">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" aria-label="Search by name, handle, email or hostel" />
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role or account status">
          <option value="">Everyone ({data.users.length})</option>
          <option value="student">Students</option><option value="moderator">Moderators</option><option value="admin">Admins</option><option value="suspended">Suspended</option>
        </select>
      </div>
      <div className="table-wrap">
        <table className="table compact">
          <thead><tr><th>Person</th><th>Role</th><th>Activity</th><th>Actions</th></tr></thead>
          <tbody>
            {list.map((u) => {
              const self = u.id === me.id;
              return (
                <tr key={u.id} className={u.suspended ? 'resolved' : undefined}>
                  <td>
                    <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                      <span className="avatar" style={{ width: 30, height: 30, background: u.colour }}><Sprite name={u.sprite} size={20} /></span>
                      <span><b>{u.name}</b> <Link to={`/u/${u.handle}`} className="small user-link">@{u.handle}</Link>{u.suspended && <span className="tag pink mini">suspended</span>}<br /><span className="small muted">{u.email} · {u.hostel || 'no hostel'}</span></span>
                    </span>
                  </td>
                  <td>
                    {self ? <span className={`tag ${ROLE_TAG[u.role]}`}>{u.role} (you)</span> : (
                      <select value={u.role} disabled={!!busy} aria-label={`Role for ${u.name}`} style={{ padding: '4px 8px', width: 130 }}
                        onChange={(e) => setConfirm({ kind: 'role', user: u, role: e.target.value })}>
                        <option value="student">student</option><option value="moderator">moderator</option><option value="admin">admin</option>
                      </select>
                    )}
                  </td>
                  <td className="small">{plural(u.recipes, 'recipe')} · {plural(u.reviews, 'review')} · {plural(u.ingredients, 'ingredient')}<br /><span className="muted">joined {daysAgo(u.joined)}{u.lastActive ? ` · seen ${daysAgo(u.lastActive)}` : ''}</span></td>
                  <td>
                    <div className="person-actions" role="group" aria-label={`Actions for ${u.name}`}>
                      {!self && <button className="btn sm white" disabled={!!busy} onClick={() => (u.suspended ? patch(u, { suspended: false }, `${u.name} can use GIKitchen again`) : setConfirm({ kind: 'suspend', user: u }))}>{u.suspended ? 'Unsuspend' : 'Suspend'}</button>}
                      {self ? <Link className="btn sm white" to="/me">My account</Link> : <button className="btn sm white" disabled={!!busy} onClick={() => setConfirm({ kind: 'password', user: u })}>Reset password</button>}
                      {!self && <button className="btn sm white danger" disabled={!!busy} onClick={() => setConfirm({ kind: 'delete', user: u })} aria-label={`Delete ${u.name}`}><Sprite name="trash" size={14} /></button>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={4} className="small muted">Nobody matches.</td></tr>}
          </tbody>
        </table>
      </div>

      {confirm?.kind === 'role' && (
        <ConfirmDialog title={`Make ${confirm.user.name} ${confirm.role === 'admin' ? 'an admin' : `a ${confirm.role}`}?`} confirmLabel="Change role" busy={!!busy} onCancel={() => setConfirm(null)}
          onConfirm={async () => { await patch(confirm.user, { role: confirm.role }, `${confirm.user.name} is now ${confirm.role === 'admin' ? 'an admin' : `a ${confirm.role}`}`); setConfirm(null); }}>
          <p>{{
            admin: 'Admins can do everything: manage people, shops and site settings.',
            moderator: 'Moderators review recipes, handle reports and feedback, and edit ingredients and prices.',
            student: 'They lose access to the admin page.',
          }[confirm.role]}</p>
        </ConfirmDialog>
      )}
      {confirm?.kind === 'suspend' && (
        <ConfirmDialog title={`Suspend ${confirm.user.name}?`} confirmLabel="Suspend" busy={!!busy} onCancel={() => setConfirm(null)}
          onConfirm={async () => { await patch(confirm.user, { suspended: true }, `${confirm.user.name} is suspended`); setConfirm(null); }}>
          <p>They're logged out and can't sign in. Their recipes stay up. You can undo this any time.</p>
        </ConfirmDialog>
      )}
      {confirm?.kind === 'password' && (
        <ConfirmDialog title={`Reset ${confirm.user.name}'s password?`} confirmLabel="Reset" busy={!!busy} onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            const res = await run(confirm.user.id, () => api(`/admin/users/${confirm.user.id}/password`, { method: 'POST' }));
            if (res) { setCopied(''); setTemp({ user: confirm.user, password: res.password }); }
            setConfirm(null);
          }}>
          <p>Their old password stops working. You'll get a temporary one to pass on in person.</p>
        </ConfirmDialog>
      )}
      {confirm?.kind === 'delete' && (
        <ConfirmDialog title={`Delete ${confirm.user.name}'s account?`} confirmLabel="Delete account" busy={!!busy} onCancel={() => setConfirm(null)}
          onConfirm={async () => { await run(confirm.user.id, () => api(`/admin/users/${confirm.user.id}`, { method: 'DELETE' }), `Deleted ${confirm.user.name}`); setConfirm(null); }}>
          <p>Their recipes, reviews, questions and photos are removed. This can't be undone. Suspending is gentler.</p>
        </ConfirmDialog>
      )}
      {temp && (
        <Modal label="Temporary password" onClose={() => { setTemp(null); setCopied(''); }}>
          <h2>New password for {temp.user.name}</h2>
          <p className="small muted">Shown once. Give it to them and ask them to change it from their profile.</p>
          <p className="temp-pass px">{temp.password}</p>
          <div role="status">{copied}</div>
          <div className="dialog-actions">
            <button className="btn white" onClick={async () => {
              try {
                await navigator.clipboard.writeText(temp.password);
                setCopied('Copied');
              } catch {
                setCopied('Select the password above and copy it manually.');
              }
            }}>Copy</button>
            <button className="btn" onClick={() => setTemp(null)}>Done</button>
          </div>
        </Modal>
      )}
    </section>
  );
}

// ---------- Settings ----------

function useSetting(key) {
  const { staff, notify } = useStore();
  const [err, setErr] = useState({ msg: '', fields: {} });
  const [busy, setBusy] = useState('');
  const save = async (value, msg = 'Saved') => {
    setBusy('save'); setErr({ msg: '', fields: {} });
    try { await staff(`/catalog/settings/${key}`, { method: 'PUT', body: value }); notify(msg, 'check'); return true; } catch (ex) { setErr({ msg: ex.message, fields: ex.fields || {} }); return false; } finally { setBusy(''); }
  };
  const [revision, setRevision] = useState(0);
  const reset = async () => {
    setBusy('reset'); setErr({ msg: '', fields: {} });
    try { await staff(`/catalog/settings/${key}`, { method: 'DELETE' }); setRevision((n) => n + 1); notify('Back to the default', 'check'); return true; } catch (ex) { setErr({ msg: ex.message, fields: {} }); return false; } finally { setBusy(''); }
  };
  return { save, reset, err, busy, revision };
}

function SettingCard({ title, hint, s, onReset, children }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <section className="pixel panel">
      <div className="row between"><h2 style={{ margin: 0 }}>{title}</h2><button type="button" className="btn sm white" disabled={!!s.busy} onClick={() => setConfirm(true)}>{s.busy === 'reset' ? 'Resetting…' : 'Reset to default'}</button></div>
      {hint && <p className="small muted" style={{ marginTop: 4 }}>{hint}</p>}
      {s.err.msg && <div className="auth-error" role="alert"><Sprite name="warning" size={20} /> {s.err.msg}</div>}
      {children}
      {confirm && <ConfirmDialog title={`Reset ${title.toLowerCase()}?`} confirmLabel="Reset" busy={!!s.busy}
        onCancel={() => setConfirm(false)} onConfirm={async () => { await onReset(); setConfirm(false); }}>
        <p>This restores the original setting for everyone and replaces your edits.</p>
      </ConfirmDialog>}
    </section>
  );
}

// Saving a different card refreshes the catalog without changing this setting.
function useSettingSync(value, setDraft, revision) {
  const previous = useRef({ value, revision });
  useEffect(() => {
    if (previous.current.revision !== revision || JSON.stringify(previous.current.value) !== JSON.stringify(value)) setDraft(value);
    previous.current = { value, revision };
  }, [value, setDraft, revision]);
}

function ChallengeSettings({ value }) {
  const s = useSetting('challenge');
  const [f, setF] = useState(value);
  useSettingSync(value, setF, s.revision);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  return (
    <SettingCard title="Weekly challenge" hint="Shown on the home page until the end date. Recipes with the tag count towards it." s={s} onReset={s.reset}>
      <form onSubmit={(e) => { e.preventDefault(); s.save({ ...f, title: f.title.trim(), desc: f.desc.trim() }, 'Challenge saved'); }} noValidate>
        <label className="row small" style={{ gap: 8, marginBottom: 10 }}><input type="checkbox" checked={f.active} onChange={set('active')} /> Show the challenge</label>
        <div className="grid two-fields">
          <label className="field"><span>Title</span><input type="text" maxLength={60} value={f.title} onChange={set('title')} /><Err msg={s.err.fields.title} /></label>
          <label className="field"><span>Ends on</span><input type="date" value={f.ends} onChange={set('ends')} /><Err msg={s.err.fields.ends} /></label>
        </div>
        <label className="field"><span>Description</span><textarea maxLength={240} value={f.desc} onChange={set('desc')} /></label>
        <div className="grid two-fields">
          <label className="field"><span>Recipes need the tag</span>
            <select value={f.tag} onChange={set('tag')}>{[...new Set([...TAGS, f.tag])].map((t) => <option key={t} value={t}>#{t}</option>)}</select><Err msg={s.err.fields.tag} />
          </label>
          <div className="field"><span>Icon</span>
            <div className="chips">{CHALLENGE_SPRITES.map((n) => (
              <button key={n} type="button" className={`icon-btn ${f.sprite === n ? 'on' : ''}`} aria-pressed={f.sprite === n} aria-label={n} onClick={() => set('sprite')(n)}><Sprite name={n} size={22} /></button>
            ))}</div>
          </div>
        </div>
        <button className="btn" disabled={!!s.busy}>{s.busy === 'save' ? 'Saving…' : 'Save challenge'}</button>
      </form>
    </SettingCard>
  );
}

function AnnouncementSettings({ value }) {
  const s = useSetting('announcement');
  const [f, setF] = useState(value);
  useSettingSync(value, setF, s.revision);
  return (
    <SettingCard title="Announcement" hint="A short note at the top of the home page, like a shop closing or a cooking event." s={s} onReset={s.reset}>
      <form onSubmit={(e) => { e.preventDefault(); s.save({ active: f.active, text: f.text.trim() }, f.active ? 'Announcement is live' : 'Announcement saved'); }} noValidate>
        <label className="row small" style={{ gap: 8, marginBottom: 10 }}><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Show it</label>
        <label className="field"><span className="field-head">Text <small className="count">{f.text.length}/200</small></span>
          <input type="text" maxLength={200} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="e.g. Tuck shop is closed on Friday" /><Err msg={s.err.fields.text} />
        </label>
        <button className="btn" disabled={!!s.busy}>{s.busy === 'save' ? 'Saving…' : 'Save announcement'}</button>
      </form>
    </SettingCard>
  );
}

function ListSettings({ settingKey, title, hint, value, prefix = '', placeholder, lower = false }) {
  const s = useSetting(settingKey);
  const [items, setItems] = useState(value);
  const [text, setText] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  useSettingSync(value, setItems, s.revision);
  const dirty = JSON.stringify(items) !== JSON.stringify(value);
  const add = (e) => {
    e.preventDefault();
    const v = lower ? text.trim().toLowerCase().replace(/\s+/g, '-') : text.trim();
    if (!v) return;
    if (items.some((i) => i.toLowerCase() === v.toLowerCase())) return setDuplicate(true);
    setDuplicate(false);
    setItems([...items, v]); setText('');
  };
  const move = (idx, dir) => { const n = [...items]; [n[idx], n[idx + dir]] = [n[idx + dir], n[idx]]; setItems(n); };
  return (
    <SettingCard title={title} hint={hint} s={s} onReset={s.reset}>
      {duplicate && <Err msg="Already on this list." />}
      <ul className="list-edit">
        {items.map((it, idx) => (
          <li key={it}>
            <span className="grow">{prefix}{it}</span>
            <button type="button" className="text-btn" disabled={idx === 0} onClick={() => move(idx, -1)} aria-label={`Move ${it} up`}>↑</button>
            <button type="button" className="text-btn" disabled={idx === items.length - 1} onClick={() => move(idx, 1)} aria-label={`Move ${it} down`}>↓</button>
            <button type="button" className="text-btn danger-link" onClick={() => setItems(items.filter((x) => x !== it))} aria-label={`Remove ${it}`}>✕</button>
          </li>
        ))}
      </ul>
      <form className="list-add" onSubmit={add}>
        <input type="text" value={text} maxLength={30} onChange={(e) => { setDuplicate(false); setText(e.target.value); }} placeholder={placeholder} aria-label={`Add to ${title}`} />
        <button className="btn sm white">Add</button>
      </form>
      <Err msg={Object.values(s.err.fields)[0]} />
      <div className="dialog-actions list-actions">
        <button type="button" className="btn" disabled={!dirty || !!s.busy || !items.length} onClick={() => s.save(items, `${title} saved`)}>{s.busy === 'save' ? 'Saving…' : 'Save list'}</button>
        {dirty && <button type="button" className="btn white" disabled={!!s.busy} onClick={() => setItems(value)}>Undo</button>}
      </div>
    </SettingCard>
  );
}

function Settings() {
  const { catalog } = useStore();
  const st = catalog?.settings;
  if (!st) return <Loading />;
  return (
    <div className="admin-cols">
      <ChallengeSettings value={st.challenge} />
      <AnnouncementSettings value={st.announcement} />
      <ListSettings settingKey="tags" title="Tags" prefix="#" lower value={st.tags} placeholder="new-tag" hint="Authors pick from these. Removing one doesn't change existing recipes, but they can't be saved with it again." />
      <ListSettings settingKey="mealTypes" title="Meal types" value={st.mealTypes} placeholder="e.g. Brunch" />
      <ListSettings settingKey="categories" title="Ingredient categories" value={st.categories} placeholder="e.g. Frozen" />
      <ListSettings settingKey="hostels" title="Hostels" value={st.hostels} placeholder="e.g. Hostel 13" hint="Shown when people sign up or edit their profile." />
    </div>
  );
}

// ---------- Page ----------

function Badges() {
  const { data, error, reload } = useFetch('/admin/badges');
  if (!data) return <Loading error={error} onRetry={reload} />;
  return <ManageBadges badges={data.badges} reload={reload} />;
}

export default function Admin() {
  const { me, isMod, isAdmin, queue, reports, catalog, openFeedback } = useStore();
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const target = params.get('tab') === 'shops' && params.has('shop') && document.querySelector('.price-panel');
    if (target) target.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [params]);
  const navigate = useNavigate();
  if (!me) return <LoginPrompt title="Staff only">Log in with a moderator or admin account.</LoginPrompt>;
  if (!isMod) {
    return (
      <div className="empty pixel">
        <Sprite name="shield" size={72} />
        <h2>Staff only</h2>
        <p className="muted">This page is for the GIKitchen team.</p>
        <button className="btn" onClick={() => navigate('/')}>Back to the kitchen</button>
      </div>
    );
  }
  const openReports = reports.filter((r) => r.status === 'open').length;
  const newIngs = (catalog?.ingredients || []).filter((i) => i.status === 'new').length;
  const tabs = [
    ['overview', 'Overview', 'chart'],
    ['queue', 'Queue', 'clipboard', queue.length],
    ['reports', 'Reports', 'flag', openReports],
    ['feedback', 'Feedback', 'chat', openFeedback],
    ['recipes', 'Recipes', 'book'],
    ['ingredients', 'Ingredients', 'basket', newIngs],
    ['shops', 'Shops & prices', 'shop'],
    ...(isAdmin ? [['people', 'People', 'people'], ['badges', 'Badges', 'medal'], ['settings', 'Settings', 'gear']] : []),
  ];
  const tab = tabs.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'overview';
  const View = { overview: Overview, queue: Queue, reports: Reports, feedback: Feedback, recipes: Recipes, ingredients: Ingredients, shops: Shops, people: People, badges: Badges, settings: Settings }[tab];

  const current = tabs.find(([key]) => key === tab);
  return (
    <div className="staff-layout">
      <nav className="staff-nav pixel" aria-label="Admin sections">
        <div className="staff-brand"><Sprite name="shield" size={28} />{isAdmin ? 'Admin' : 'Moderation'}</div>
        <div className="admin-tabs">
          {tabs.map(([k, label, icon, count]) => (
            <Link key={k} to={`/admin?tab=${k}`} aria-current={tab === k ? 'page' : undefined}>
              <Sprite name={icon} size={22} />{label}{count > 0 && <span className="count">{count}</span>}
            </Link>
          ))}
        </div>
        <select aria-label="Admin section" value={tab} onChange={(e) => setParams({ tab: e.target.value })}>
          {tabs.map(([k, label, , count]) => <option key={k} value={k}>{label}{count > 0 ? ` (${count})` : ''}</option>)}
        </select>
      </nav>
      <div className="staff-main">
        <h1>{current[1]}</h1>
        <View key={me.id + ':' + params.toString()} />
      </div>
    </div>
  );
}
