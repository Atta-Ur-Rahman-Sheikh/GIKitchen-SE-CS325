import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { useStore } from '../state/store.jsx';
import { ING, SHOP } from '../data/ingredients.js';
import { APPLIANCE } from '../data/meta.js';
import { daysAgo, formatQty } from '../lib/recipeMath.js';
import { RecipeArt } from '../components/ui.jsx';

export function QueueItem({ r }) {
  const { moderate, notify, userOf } = useStore();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const author = userOf(r.author);

  const act = async (status) => {
    if (status === 'rejected' && !reason.trim()) return setError('Add a reason so the author knows what to fix.');
    setBusy(status); setError('');
    try {
      await moderate(r.id, status, reason.trim());
      notify(status === 'approved' ? 'Approved and published!' : 'Sent back to the author', status === 'approved' ? 'sparkle' : 'pot');
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  };

  return (
    <article className="pixel panel">
      <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
        <div className="mod-art" style={{ background: r.colour }}><RecipeArt recipe={r} size={64} /></div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h3 style={{ marginBottom: 2 }}><Link to={`/recipe/${r.id}`}>{r.title}</Link></h3>
          <p className="small muted" style={{ margin: 0 }}>by @{author.handle} · {daysAgo(r.created)} · {r.prep + r.cook} min · serves {r.servings}</p>
          <p className="small" style={{ margin: '4px 0 0' }}>{r.desc || <i className="muted">No description</i>}</p>
          <div className="chips" style={{ marginTop: 6 }}>
            {r.appliances.map((a) => <span key={a} className="tag">{APPLIANCE[a]?.name || a}</span>)}
            {r.tags.map((t) => <span key={t} className="tag mint">#{t}</span>)}
          </div>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', marginTop: 14 }}>
        <div>
          <b className="px">Ingredients</b>
          <ul className="small">{r.ingredients.filter((i) => ING[i.id]).map((i) => <li key={i.id}>{formatQty(i.qty, ING[i.id].unit)} {ING[i.id].name}{i.note ? `, ${i.note}` : ''}{i.optional ? ' (optional)' : ''}</li>)}</ul>
        </div>
        <div>
          <b className="px">Steps</b>
          <ol className="small">{r.steps.map((s, i) => <li key={i}>{s.text}{s.photo ? ' (photo)' : ''}</li>)}</ol>
        </div>
      </div>
      <input type="text" placeholder="Reason, if sending it back" value={reason} maxLength={300}
        onChange={(e) => { setReason(e.target.value); setError(''); }} aria-label={`Reason for rejecting ${r.title}`} className={error ? 'invalid' : undefined} />
      {error && <span className="field-error" role="alert"><Sprite name="tomato" size={14} /> {error}</span>}
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn green" disabled={!!busy} onClick={() => act('approved')}>{busy === 'approved' ? 'Publishing…' : 'Approve'}</button>
        <button className="btn red" disabled={!!busy} onClick={() => act('rejected')}>{busy === 'rejected' ? 'Sending…' : 'Send back'}</button>
      </div>
    </article>
  );
}

export function ReportRow({ rp }) {
  const { resolveReport, notify, userOf } = useStore();
  const [busy, setBusy] = useState('');
  const ing = ING[rp.target];
  const act = async (action) => {
    setBusy(action);
    try {
      await resolveReport(rp.id, action);
      notify(action === 'apply' ? 'Shop price updated' : 'Report dismissed', action === 'apply' ? 'coin' : 'pot');
    } catch (err) {
      notify(err.message, 'tomato', 'error');
      setBusy('');
    }
  };
  return (
    <tr className={rp.status !== 'open' ? 'resolved' : undefined}>
      <td>{rp.kind === 'availability' ? <span className="tag butter">Price</span> : <span className="tag pink">Recipe</span>}</td>
      <td>
        {rp.kind === 'availability'
          ? <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{ing && <Sprite name={ing.sprite} size={20} />}{ing?.name || rp.target}</span>
          : <Link to={`/recipe/${rp.target}`}>{rp.recipeTitle || rp.target}</Link>}
      </td>
      <td className="small">
        {rp.kind === 'availability'
          ? `${SHOP[rp.shop]?.name || rp.shop}: ${rp.price != null ? `Rs ${rp.price}` : 'no price'}, ${rp.inStock ? 'in stock' : 'out of stock'}`
          : rp.text}
        <div className="muted">@{userOf(rp.user).handle} · {daysAgo(rp.date)}</div>
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        {rp.status === 'open' ? (
          <>
            {rp.kind === 'availability' && <button className="btn sm green" disabled={!!busy} onClick={() => act('apply')}>{busy === 'apply' ? '…' : 'Apply'}</button>}
            <button className="btn sm white" disabled={!!busy} onClick={() => act('dismiss')}>{busy === 'dismiss' ? '…' : 'Dismiss'}</button>
          </>
        ) : <span className="small muted">{rp.status === 'applied' ? 'Applied' : 'Dismissed'}</span>}
      </td>
    </tr>
  );
}

// Moderation now lives on the admin page.
export default function Moderate() {
  return <Navigate to="/admin?tab=queue" replace />;
}
