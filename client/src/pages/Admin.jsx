import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { ConfirmDialog, LoginPrompt, Modal, RecipeArt, UserLink } from '../components/ui.jsx';
import { FOOD_SPRITES } from '../components/NewIngredient.jsx';
import { useStore } from '../state/store.jsx';
import { api } from '../lib/api.js';
import { INGREDIENTS, ING, SHOPS } from '../data/ingredients.js';
import { APPLIANCE, CATEGORIES, TAGS, UNITS } from '../data/meta.js';
import { daysAgo } from '../lib/recipeMath.js';
import { QueueItem, ReportRow } from './Moderate.jsx';

const SHOP_SPRITES = ['shop', 'tea', 'bread', 'noodles', 'chips', 'apple', 'milk', 'pot', 'coin', 'kettle'];
const CHALLENGE_SPRITES = ['kettle', 'ricecooker', 'sandwichmaker', 'microwave', 'pan', 'noodles', 'egg', 'tea', 'chefhat', 'star', 'heart', 'sparkle'];

/** Loads a GET endpoint; reload() fetches again. */
function useFetch(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: '' }));
    try { setState({ data: await api(path), error: '', loading: false }); } catch (err) { setState({ data: null, error: err.message, loading: false }); }
  }, [path]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

function Loading({ error, onRetry }) {
  if (error) return <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {error} <button className="btn sm white" onClick={onRetry}>Try again</button></div>;
  return <p className="muted px"><Sprite name="kettle" size={22} className="bob" /> Loading…</p>;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const Err = ({ msg }) => (msg ? <span className="field-error"><Sprite name="tomato" size={14} /> {msg}</span> : null);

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
  const max = Math.max(1, ...series.map((d) => d.n));
  const total = series.reduce((s, d) => s + d.n, 0);
  const h = series[hover];
  return (
    <figure className="col-chart" aria-label={`${label} per day`}>
      <div className="col-chart-head small">
        {h ? <span><b>{h.n}</b> on {shortDay(h.day)}</span> : <span><b>{total}</b> in {series.length} days</span>}
        <span className="muted">max {max}</span>
      </div>
      <div className="col-chart-plot" onMouseLeave={() => setHover(null)}>
        {series.map((d, i) => (
          <button type="button" key={d.day} className={`col ${hover === i ? 'on' : ''}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)}
            aria-label={`${shortDay(d.day)}: ${d.n}`}>
            <i style={{ height: `${(d.n / max) * 100}%` }} />
          </button>
        ))}
      </div>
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
  const { queue, reports, openFeedback, isAdmin } = useStore();
  const items = [
    ['clock', queue.length, 'recipes to review', '/admin?tab=queue'],
    ['tomato', reports.filter((r) => r.status === 'open').length, 'reports to check', '/admin?tab=reports'],
    ['hand', openFeedback, 'bugs and ideas', '/admin?tab=feedback'],
    ['apple', t.newIngredients, 'new ingredients to check', '/admin?tab=ingredients&show=new'],
    ['coin', stale, 'old prices to recheck', '/admin?tab=shops'],
    ['tea', t.unanswered, 'unanswered questions', '/explore'],
  ];
  const total = items.slice(0, 4).reduce((n, [, c]) => n + c, 0);
  return (
    <section className="pixel panel">
      <h2 style={{ margin: 0 }}>{total ? 'To do' : 'All caught up'}</h2>
      <p className="small muted" style={{ margin: '4px 0 0' }}>{total ? 'Tap one to deal with it.' : `Nothing waiting. ${isAdmin ? 'Maybe check the settings or ' : ''}Recheck a few prices if you have time.`}</p>
      <div className="todo-list">
        {items.map(([sp, n, label, to]) => (
          <Link key={label} to={to} className={`todo ${n ? '' : 'zero'}`}><Sprite name={sp} size={28} /><b>{n}</b><span className="small">{label}</span></Link>
        ))}
      </div>
    </section>
  );
}

function Overview() {
  const { userOf } = useStore();
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState('visits');
  const { data, error, loading, reload } = useFetch(`/admin/stats?days=${days}`);
  if (!data) return <Loading error={error} onRetry={reload} />;
  const t = data.totals;
  return (
    <div className={`stack ${loading ? 'dim' : ''}`}>
      <TodoPanel t={t} stale={data.stalePrices.length} />
      <div className="tiles">
        <Tile sprite="chefhat" label="People" value={t.users} sub={`${t.newUsers7} new this week`} />
        <Tile sprite="heart" label="Active this week" value={t.active7} sub={`${t.active30} this month`} />
        <Tile sprite="star" label="Visits this week" value={t.visits7} />
        <Tile sprite="pot" label="Published recipes" value={t.published} sub={`${t.rejected} sent back`} />
        <Tile sprite="clock" label="Waiting for review" value={t.pending} to="/admin?tab=queue" />
        <Tile sprite="tomato" label="Open reports" value={t.openReports} to="/admin?tab=reports" />
        <Tile sprite="sparkle" label="Reviews" value={t.reviews} sub={t.avgStars ? `avg ${t.avgStars} ★` : 'no ratings yet'} />
        <Tile sprite="egg" label="Cooked" value={t.cooked} sub={`${t.favourites} saves`} />
        <Tile sprite="tea" label="Questions" value={t.questions} sub={`${t.unanswered} unanswered`} />
        <Tile sprite="apple" label="Ingredients" value={t.ingredients} sub={`${t.newIngredients} new to check`} to="/admin?tab=ingredients" />
        <Tile sprite="shop" label="Shops" value={t.shops} sub={`${t.prices} prices`} to="/admin?tab=shops" />
      </div>

      <section className="pixel panel">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Activity</h2>
          <div className="row" style={{ gap: 6 }}>
            {[7, 30, 90].map((d) => <button key={d} className={`chip ${days === d ? 'on' : ''}`} aria-pressed={days === d} onClick={() => setDays(d)}>{d} days</button>)}
          </div>
        </div>
        <div className="chips" style={{ margin: '10px 0' }} role="tablist">
          {METRICS.map(([k, l]) => <button key={k} role="tab" aria-selected={metric === k} className={`chip ${metric === k ? 'on' : ''}`} onClick={() => setMetric(k)}>{l}</button>)}
        </div>
        <ColumnChart series={data[metric]} label={METRICS.find(([k]) => k === metric)[1]} />
      </section>

      <div className="admin-cols">
        <section className="pixel panel">
          <h2>Most cooked recipes</h2>
          {data.topRecipes.length === 0 ? <p className="small muted">No published recipes yet.</p> : (
            <table className="table compact">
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
                <Link to={`/u/${u.handle}`} className="px user-link">@{u.handle}</Link>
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
      </div>

      <section className="pixel panel">
        <div className="row between"><h2 style={{ margin: 0 }}>Prices not checked for a month</h2>{data.stalePrices.length > 0 && <span className="small muted">Tap one to update it</span>}<Link to="/admin?tab=shops" className="btn sm white">Update prices</Link></div>
        {data.stalePrices.length === 0 ? <p className="small muted">All prices were checked in the last 30 days.</p> : (
          <div className="chips" style={{ marginTop: 10 }}>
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
  if (!queue.length) return <div className="empty pixel"><Sprite name="sparkle" size={60} /><p className="muted">All caught up.</p></div>;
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
      {shown.length === 0 ? <div className="empty pixel"><Sprite name="sparkle" size={60} /><p className="muted">No open reports.</p></div> : (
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

const FB_KIND = { bug: ['Bug', 'pink', 'tomato'], idea: ['Idea', 'mint', 'sparkle'], other: ['Other', '', 'tea'] };

function FeedbackItem({ f, onChanged }) {
  const { notify } = useStore();
  const [note, setNote] = useState(f.note || '');
  const [busy, setBusy] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const [kindLabel, kindCls, sprite] = FB_KIND[f.kind] || FB_KIND.other;
  const run = async (key, opts, msg) => {
    setBusy(key);
    try { await api(`/feedback/${f.id}`, opts); notify(msg, 'sparkle'); await onChanged(); } catch (err) { notify(err.message, 'tomato', 'error'); setBusy(''); }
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
          <input type="text" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Team note, e.g. fixed in the next update" aria-label="Team note" style={{ flex: 1, minWidth: 180, padding: '5px 10px' }} />
          {note !== (f.note || '') && <button type="button" className="btn sm white" disabled={!!busy} onClick={() => run('note', { method: 'PATCH', body: { note } }, 'Note saved')}>Save note</button>}
          {f.status === 'open'
            ? <button type="button" className="btn sm green" disabled={!!busy} onClick={() => run('done', { method: 'PATCH', body: { status: 'done', note } }, 'Marked as done')}>{busy === 'done' ? '…' : 'Mark done'}</button>
            : <button type="button" className="btn sm white" disabled={!!busy} onClick={() => run('open', { method: 'PATCH', body: { status: 'open' } }, 'Reopened')}>Reopen</button>}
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
      <div className="row between">
        <div className="chips">
          {[['open', `Open (${all.filter((f) => f.status === 'open').length})`], ['done', 'Done'], ['all', `All (${all.length})`]].map(([k, l]) => (
            <button key={k} className={`chip ${show === k ? 'on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>
          ))}
        </div>
        <div className="chips">
          {[['', 'Any kind'], ['bug', 'Bugs'], ['idea', 'Ideas'], ['other', 'Other']].map(([k, l]) => (
            <button key={k} className={`chip ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>
          ))}
        </div>
      </div>
      {list.length === 0
        ? <div className="empty pixel"><Sprite name="sparkle" size={60} /><p className="muted">{show === 'open' ? 'Nothing open. Nice.' : 'Nothing here.'}</p></div>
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
    && (!q || `${r.title} ${userOf(r.author).handle}`.toLowerCase().includes(q.toLowerCase())));
  const run = async (key, fn, msg) => {
    setBusy(key);
    try { await fn(); notify(msg, 'sparkle'); await reload(); return true; } catch (err) { notify(err.message, 'tomato', 'error'); return false; } finally { setBusy(''); }
  };
  const moderate = (r, st, why = '') => staff(`/recipes/${encodeURIComponent(r.id)}/moderation`, { method: 'PATCH', body: { status: st, reason: why } });

  return (
    <section className="pixel panel">
      <div className="row" style={{ marginBottom: 12 }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or author…" aria-label="Search recipes" style={{ flex: 1, minWidth: 200 }} />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" style={{ width: 170 }}>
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
                    <span className="mini-art" style={{ background: r.colour }}><RecipeArt recipe={r} size={26} /></span>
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
        <Modal label="Take down recipe" onClose={() => setTakeDown(null)}>
          <h2>Take down "{takeDown.title}"?</h2>
          <p className="small muted">It's hidden from everyone except the author, who sees your note and can edit and resend it.</p>
          <label className="field"><span>What needs fixing</span>
            <textarea value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The water amount in step 2 is wrong." />
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn white" onClick={() => setTakeDown(null)}>Cancel</button>
            <button className="btn red" disabled={!reason.trim() || !!busy}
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
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const fixedGrams = UNITS.find((u) => u.id === f.unit)?.grams;

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await staff(`/catalog/ingredients/${encodeURIComponent(ing.id)}`, {
        method: 'PATCH',
        body: {
          name: f.name.trim(), category: f.category, unit: f.unit, sprite: f.sprite, always: f.always,
          ...(fixedGrams ? {} : { grams: Number(f.grams) || 1 }),
          packQty: Number(f.packQty) || 1, packPrice: numOrNull(f.packPrice),
          kcal: numOrNull(f.kcal), protein: numOrNull(f.protein), carbs: numOrNull(f.carbs), fat: numOrNull(f.fat),
        },
      });
      notify(`Saved ${f.name.trim()}`, 'sparkle');
      onClose();
    } catch (ex) { setErr({ msg: ex.message, fields: ex.fields || {} }); setBusy(false); }
  };
  const F = (k) => err.fields[k];

  return (
    <Modal label={`Edit ${ing.name}`} onClose={onClose}>
      <h2 className="row" style={{ gap: 8 }}><Sprite name={f.sprite} size={32} /> Edit ingredient</h2>
      {err.msg && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {err.msg}</div>}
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
          <label className="field"><span>…for this many</span><input type="number" min="0" step="any" value={f.packQty} onChange={set('packQty')} /><Err msg={F('packQty')} /></label>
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
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn white" onClick={onClose}>Cancel</button>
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
    <Modal label={`Merge ${ing.name}`} onClose={onClose}>
      <h2>Merge "{ing.name}"</h2>
      <p className="small muted">Use this for duplicates. Recipes, pantries and prices move to the ingredient you pick, then "{ing.name}" is removed.</p>
      <label className="field"><span>Keep this one</span>
        <select value={into} onChange={(e) => { setInto(e.target.value); setErr(''); }}>
          <option value="">Choose…</option>
          {options.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.cat})</option>)}
        </select>
        <Err msg={err} />
      </label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn white" onClick={onClose}>Cancel</button>
        <button className="btn red" disabled={!into || busy} onClick={async () => {
          setBusy(true);
          try {
            await staff(`/catalog/ingredients/${encodeURIComponent(ing.id)}/merge`, { method: 'POST', body: { into } });
            notify(`Merged into ${ING[into]?.name || into}`, 'sparkle');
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
    && (!q || `${i.name} ${i.cat}`.toLowerCase().includes(q.toLowerCase()))), [q, show, catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = { new: INGREDIENTS.filter((i) => i.status === 'new').length, nonut: INGREDIENTS.filter((i) => !i.n).length, noprice: INGREDIENTS.filter((i) => i.pack?.price == null).length };

  const approve = async (i) => {
    setBusy(i.id);
    try { await staff(`/catalog/ingredients/${encodeURIComponent(i.id)}/approve`, { method: 'POST' }); notify(`${i.name} checked`, 'sparkle'); } catch (err) { notify(err.message, 'tomato', 'error'); } finally { setBusy(''); }
  };

  return (
    <section className="pixel panel">
      <div className="row" style={{ marginBottom: 12 }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ingredients…" aria-label="Search ingredients" style={{ flex: 1, minWidth: 200 }} />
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
                  <span className="small muted">{i.cat}{i.addedBy ? ` · added by @${userOf(i.addedBy).handle}` : ''}</span>
                </td>
                <td className="small">{i.unit}{i.unit !== 'g' && i.unit !== 'ml' ? ` (${i.grams} g)` : ''}</td>
                <td className="small">{i.pack?.price != null ? `Rs ${i.pack.price}${i.pack.qty > 1 ? ` / ${i.pack.qty}` : ''}` : <span className="muted">unknown</span>}</td>
                <td className="small">{i.n ? i.n.kcal : <span className="muted">–</span>}</td>
                <td className="small">{i.at.length}</td>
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
            try { await staff(`/catalog/ingredients/${encodeURIComponent(toDelete.id)}`, { method: 'DELETE' }); notify(`Deleted ${toDelete.name}`, 'trash'); setToDelete(null); } catch (err) { notify(err.message, 'tomato', 'error'); setToDelete(null); } finally { setBusy(''); }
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
    <Modal label={shop ? `Edit ${shop.name}` : 'Add a shop'} onClose={onClose}>
      <h2>{shop ? 'Edit shop' : 'Add a shop'}</h2>
      {err.msg && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {err.msg}</div>}
      <form onSubmit={save} noValidate>
        <label className="field"><span>Name</span><input type="text" maxLength={40} value={f.name} onChange={set('name')} autoFocus className={err.fields.name ? 'invalid' : undefined} /><Err msg={err.fields.name} /></label>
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
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn white" onClick={onClose}>Cancel</button>
          <button className="btn red" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function PriceRow({ ing, shop, current }) {
  const { staff, notify } = useStore();
  const [price, setPrice] = useState(blank(current?.price));
  const [inStock, setInStock] = useState(current ? current.inStock : true);
  const [busy, setBusy] = useState(false);
  const dirty = price !== blank(current?.price) || inStock !== (current ? current.inStock : true);
  const run = async (opts, msg) => {
    setBusy(true);
    try { await staff(...opts); notify(msg, 'coin'); } catch (err) { notify(err.message, 'tomato', 'error'); } finally { setBusy(false); }
  };
  return (
    <tr>
      <td><span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><Sprite name={ing.sprite} size={22} /> {ing.name}</span></td>
      <td><input type="number" min="0" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} aria-label={`Price of ${ing.name}`} placeholder="–" style={{ width: 90, padding: '4px 8px' }} /></td>
      <td><label className="row small" style={{ gap: 4 }}><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} /> in stock</label></td>
      <td className="small muted">{current ? daysAgo(current.confirmed) : 'never'}</td>
      <td className="actions">
        <button className="btn sm green" disabled={busy || price === '' || (!dirty && !!current)}
          onClick={() => run(['/catalog/prices', { method: 'PUT', body: { ingredient: ing.id, shop: shop.id, price: Number(price), inStock } }], `${ing.name} at ${shop.name}: Rs ${price}`)}>
          {current && !dirty ? 'Saved' : 'Save'}
        </button>
        {current && !dirty && <button className="btn sm white" disabled={busy} title="Mark as checked today" onClick={() => run(['/catalog/prices', { method: 'PUT', body: { ingredient: ing.id, shop: shop.id, price: current.price, inStock: current.inStock } }], 'Marked as checked today')}>Still right</button>}
        {current && <button className="btn sm white danger" disabled={busy} aria-label={`Remove ${ing.name} from ${shop.name}`} onClick={() => run([`/catalog/prices/${encodeURIComponent(ing.id)}/${encodeURIComponent(shop.id)}`, { method: 'DELETE' }], `${ing.name} removed from ${shop.name}`)}><Sprite name="trash" size={14} /></button>}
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
  const [onlyListed, setOnlyListed] = useState(true);
  const shop = shops.find((s) => s.id === shopId) || shops[0];
  const prices = Object.fromEntries((catalog?.prices || []).filter((p) => p.shop === shop?.id).map((p) => [p.ingredient, p]));
  const rows = INGREDIENTS.filter((i) => !i.always && (!onlyListed || prices[i.id] || q) && (!q || i.name.toLowerCase().includes(q.toLowerCase())));

  const move = async (idx, dir) => {
    const ids = shops.map((s) => s.id);
    [ids[idx], ids[idx + dir]] = [ids[idx + dir], ids[idx]];
    try { await staff('/catalog/shops/order', { method: 'PUT', body: { ids } }); } catch (err) { notify(err.message, 'tomato', 'error'); }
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
              <span className="small muted">{(catalog?.prices || []).filter((p) => p.shop === s.id).length} prices</span>
              {isAdmin && (
                <span className="actions">
                  <button className="btn sm white" disabled={idx === 0} onClick={() => move(idx, -1)} aria-label={`Move ${s.name} up`}>↑</button>
                  <button className="btn sm white" disabled={idx === shops.length - 1} onClick={() => move(idx, 1)} aria-label={`Move ${s.name} down`}>↓</button>
                  <button className="btn sm white" onClick={() => setEditing(s)}>Edit</button>
                  <button className="btn sm white danger" onClick={() => setToDelete(s)} aria-label={`Delete ${s.name}`}><Sprite name="trash" size={14} /></button>
                </span>
              )}
            </li>
          ))}
        </ul>
        {!isAdmin && <p className="small muted">Only admins can add or change shops. You can still update prices below.</p>}
      </section>

      {shop && (
        <section className="pixel panel">
          <h2>Prices</h2>
          <div className="row" style={{ marginBottom: 12 }}>
            <select value={shop.id} onChange={(e) => setShopId(e.target.value)} aria-label="Shop" style={{ width: 200 }}>{shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an ingredient to price…" aria-label="Find ingredient" style={{ flex: 1, minWidth: 180 }} />
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={onlyListed} onChange={(e) => setOnlyListed(e.target.checked)} /> Only what this shop sells</label>
          </div>
          <div className="table-wrap">
            <table className="table compact">
              <thead><tr><th>Ingredient</th><th>Price (Rs)</th><th>Stock</th><th>Checked</th><th /></tr></thead>
              <tbody>
                {rows.map((i) => <PriceRow key={`${shop.id}-${i.id}-${prices[i.id]?.price}-${prices[i.id]?.confirmed}-${prices[i.id]?.inStock}`} ing={i} shop={shop} current={prices[i.id]} />)}
                {!rows.length && <tr><td colSpan={5} className="small muted">No prices at {shop.name} yet. Search for an ingredient above to add one.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {editing && <ShopEditor shop={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {toDelete && (
        <ConfirmDialog title={`Delete ${toDelete.name}?`} onCancel={() => setToDelete(null)}
          onConfirm={async () => {
            try { await staff(`/catalog/shops/${encodeURIComponent(toDelete.id)}`, { method: 'DELETE' }); notify(`Deleted ${toDelete.name}`, 'trash'); } catch (err) { notify(err.message, 'tomato', 'error'); }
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
  const { me, notify } = useStore();
  const { data, error, reload } = useFetch('/admin/users');
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [temp, setTemp] = useState(null);
  const [confirm, setConfirm] = useState(null); // { kind, user }
  const [busy, setBusy] = useState('');
  if (!data) return <Loading error={error} onRetry={reload} />;
  const list = data.users.filter((u) => (!role || (role === 'suspended' ? u.suspended : u.role === role))
    && (!q || `${u.name} ${u.handle} ${u.email} ${u.hostel || ''}`.toLowerCase().includes(q.toLowerCase())));

  const run = async (key, fn, msg) => {
    setBusy(key);
    try { const res = await fn(); if (msg) notify(msg, 'sparkle'); await reload(); return res; } catch (err) { notify(err.message, 'tomato', 'error'); return null; } finally { setBusy(''); }
  };
  const patch = (u, body, msg) => run(u.id, () => api(`/admin/users/${u.id}`, { method: 'PATCH', body }), msg);

  return (
    <section className="pixel panel">
      <div className="row" style={{ marginBottom: 12 }}>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, handle, email or hostel…" aria-label="Search people" style={{ flex: 1, minWidth: 200 }} />
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter" style={{ width: 170 }}>
          <option value="">Everyone ({data.users.length})</option>
          <option value="student">Students</option><option value="moderator">Moderators</option><option value="admin">Admins</option><option value="suspended">Suspended</option>
        </select>
      </div>
      <div className="table-wrap">
        <table className="table compact">
          <thead><tr><th>Person</th><th>Role</th><th>Activity</th><th /></tr></thead>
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
                      <select value={u.role} disabled={busy === u.id} aria-label={`Role for ${u.name}`} style={{ padding: '4px 8px', width: 130 }}
                        onChange={(e) => setConfirm({ kind: 'role', user: u, role: e.target.value })}>
                        <option value="student">student</option><option value="moderator">moderator</option><option value="admin">admin</option>
                      </select>
                    )}
                  </td>
                  <td className="small">{plural(u.recipes, 'recipe')} · {plural(u.reviews, 'review')} · {plural(u.ingredients, 'ingredient')}<br /><span className="muted">joined {daysAgo(u.joined)}{u.lastActive ? ` · seen ${daysAgo(u.lastActive)}` : ''}</span></td>
                  <td className="actions">
                    {!self && <button className="btn sm white" disabled={busy === u.id} onClick={() => (u.suspended ? patch(u, { suspended: false }, `${u.name} can use GIKitchen again`) : setConfirm({ kind: 'suspend', user: u }))}>{u.suspended ? 'Unsuspend' : 'Suspend'}</button>}
                    <button className="btn sm white" disabled={busy === u.id} onClick={() => setConfirm({ kind: 'password', user: u })}>Reset password</button>
                    {!self && <button className="btn sm white danger" disabled={busy === u.id} onClick={() => setConfirm({ kind: 'delete', user: u })} aria-label={`Delete ${u.name}`}><Sprite name="trash" size={14} /></button>}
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
            if (res) setTemp({ user: confirm.user, password: res.password });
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
        <Modal label="Temporary password" onClose={() => setTemp(null)}>
          <h2>New password for {temp.user.name}</h2>
          <p className="small muted">Shown once. Give it to them and ask them to change it from their profile.</p>
          <p className="temp-pass px">{temp.password}</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn white" onClick={() => navigator.clipboard?.writeText(temp.password).then(() => notify('Copied', 'sparkle'))}>Copy</button>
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
    try { await staff(`/catalog/settings/${key}`, { method: 'PUT', body: value }); notify(msg, 'sparkle'); return true; } catch (ex) { setErr({ msg: ex.message, fields: ex.fields || {} }); return false; } finally { setBusy(''); }
  };
  const reset = async () => {
    setBusy('reset'); setErr({ msg: '', fields: {} });
    try { await staff(`/catalog/settings/${key}`, { method: 'DELETE' }); notify('Back to the default', 'sparkle'); return true; } catch (ex) { setErr({ msg: ex.message, fields: {} }); return false; } finally { setBusy(''); }
  };
  return { save, reset, err, busy };
}

function SettingCard({ title, hint, s, onReset, children }) {
  return (
    <section className="pixel panel">
      <div className="row between"><h2 style={{ margin: 0 }}>{title}</h2><button type="button" className="btn sm white" disabled={!!s.busy} onClick={onReset}>{s.busy === 'reset' ? 'Resetting…' : 'Reset to default'}</button></div>
      {hint && <p className="small muted" style={{ marginTop: 4 }}>{hint}</p>}
      {s.err.msg && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {s.err.msg}</div>}
      {children}
    </section>
  );
}

function ChallengeSettings({ value }) {
  const s = useSetting('challenge');
  const [f, setF] = useState(value);
  useEffect(() => setF(value), [value]);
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
  useEffect(() => setF(value), [value]);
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
  useEffect(() => setItems(value), [value]);
  const dirty = JSON.stringify(items) !== JSON.stringify(value);
  const add = (e) => {
    e.preventDefault();
    const v = lower ? text.trim().toLowerCase().replace(/\s+/g, '-') : text.trim();
    if (!v || items.some((i) => i.toLowerCase() === v.toLowerCase())) return setText('');
    setItems([...items, v]); setText('');
  };
  const move = (idx, dir) => { const n = [...items]; [n[idx], n[idx + dir]] = [n[idx + dir], n[idx]]; setItems(n); };
  return (
    <SettingCard title={title} hint={hint} s={s} onReset={s.reset}>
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
      <form className="row" onSubmit={add} style={{ marginTop: 8 }}>
        <input type="text" value={text} maxLength={30} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={`Add to ${title}`} style={{ flex: 1, minWidth: 160 }} />
        <button className="btn sm white">Add</button>
      </form>
      <Err msg={Object.values(s.err.fields)[0]} />
      <div className="row" style={{ marginTop: 10 }}>
        <button type="button" className="btn" disabled={!dirty || !!s.busy || !items.length} onClick={() => s.save(items, `${title} saved`)}>{s.busy === 'save' ? 'Saving…' : 'Save list'}</button>
        {dirty && <button type="button" className="btn sm white" onClick={() => setItems(value)}>Undo changes</button>}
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

export default function Admin() {
  const { me, isMod, isAdmin, queue, reports, catalog, openFeedback } = useStore();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  if (!me) return <LoginPrompt title="Staff only">Log in with a moderator or admin account.</LoginPrompt>;
  if (!isMod) {
    return (
      <div className="empty pixel">
        <Sprite name="chefhat" size={72} />
        <h2>Staff only</h2>
        <p className="muted">This page is for the GIKitchen team.</p>
        <button className="btn" onClick={() => navigate('/')}>Back to the kitchen</button>
      </div>
    );
  }
  const openReports = reports.filter((r) => r.status === 'open').length;
  const newIngs = (catalog?.ingredients || []).filter((i) => i.status === 'new').length;
  const tabs = [
    ['overview', 'Overview', 'star'],
    ['queue', 'Queue', 'clock', queue.length],
    ['reports', 'Reports', 'tomato', openReports],
    ['feedback', 'Feedback', 'hand', openFeedback],
    ['recipes', 'Recipes', 'pot'],
    ['ingredients', 'Ingredients', 'apple', newIngs],
    ['shops', 'Shops & prices', 'shop'],
    ...(isAdmin ? [['people', 'People', 'chefhat'], ['settings', 'Settings', 'sparkle']] : []),
  ];
  const tab = tabs.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'overview';
  const View = { overview: Overview, queue: Queue, reports: Reports, feedback: Feedback, recipes: Recipes, ingredients: Ingredients, shops: Shops, people: People, settings: Settings }[tab];

  return (
    <>
      <div className="page-head"><Sprite name="chefhat" size={44} /><h1>{isAdmin ? 'Admin' : 'Moderation'}</h1></div>
      <nav className="tabs admin-tabs" role="tablist" aria-label="Admin sections">
        {tabs.map(([k, l, sp, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setParams({ tab: k })}>
            <Sprite name={sp} size={18} /> {l}{n > 0 && <span className="count">{n}</span>}
          </button>
        ))}
      </nav>
      <View key={tab} />
    </>
  );
}
