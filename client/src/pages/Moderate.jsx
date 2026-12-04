import { useState } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { useStore } from '../state/store.jsx';
import { ING } from '../data/ingredients.js';
import { APPLIANCE } from '../data/meta.js';
import { formatQty } from '../lib/recipeMath.js';

export default function Moderate() {
  const { submitted, moderate, reports, notify } = useStore();
  const [reasons, setReasons] = useState({});
  const queue = submitted.filter((r) => r.status === 'pending');

  return (
    <>
      <h1 className="row" style={{ gap: 12 }}><Sprite name="chefhat" size={48} /> Moderator queue</h1>
      <div className="notice" style={{ marginBottom: 20 }}><Sprite name="sparkle" size={20} /> Demo view. In the real app only Moderators and Admins can open this page.</div>

      <section className="section">
        <h2>Recipes waiting ({queue.length})</h2>
        {queue.length === 0 && <div className="empty pixel"><Sprite name="sparkle" size={60} /><p>Queue is empty. <Link to="/add">Submit a recipe</Link> to try the workflow.</p></div>}
        <div className="stack">
          {queue.map((r) => (
            <article key={r.id} className="pixel panel">
              <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
                <div style={{ background: r.colour, border: '3px solid var(--ink)', width: 90, height: 90, display: 'grid', placeItems: 'center' }}><Sprite name={r.sprite} size={64} /></div>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <h3>{r.title}</h3>
                  <p className="small" style={{ margin: 0 }}>{r.desc || <i className="muted">No description</i>}</p>
                  <div className="chips" style={{ marginTop: 6 }}>
                    {r.appliances.map((a) => <span key={a} className="tag">{APPLIANCE[a]?.name}</span>)}
                    {r.tags.map((t) => <span key={t} className="tag mint">#{t}</span>)}
                  </div>
                </div>
              </div>
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', marginTop: 14 }}>
                <div>
                  <b className="px">Ingredients</b>
                  <ul className="small">{r.ingredients.map((i) => <li key={i.id}>{formatQty(i.qty, ING[i.id].unit)} {ING[i.id].name}{i.optional ? ' (optional)' : ''}</li>)}</ul>
                </div>
                <div>
                  <b className="px">Steps</b>
                  <ol className="small">{r.steps.map((s, i) => <li key={i}>{s.text}</li>)}</ol>
                </div>
              </div>
              <input type="text" placeholder="Reason (required to reject)" value={reasons[r.id] || ''} onChange={(e) => setReasons({ ...reasons, [r.id]: e.target.value })} aria-label="Rejection reason" />
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn green" onClick={() => { moderate(r.id, 'approved'); notify('Approved and published!', 'sparkle'); }}>Approve</button>
                <button className="btn red" onClick={() => {
                  if (!(reasons[r.id] || '').trim()) return notify('A rejection needs a reason', 'tomato');
                  moderate(r.id, 'rejected', reasons[r.id].trim());
                  notify('Sent back to the author', 'pot');
                }}>Reject</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Reports ({reports.length})</h2>
        {reports.length === 0 ? <p className="muted">No reports yet.</p> : (
          <table className="table pixel-flat">
            <thead><tr><th>Type</th><th>Item</th><th>Details</th><th>Date</th></tr></thead>
            <tbody>
              {reports.map((rp, i) => (
                <tr key={i}>
                  <td>{rp.kind}</td>
                  <td>{rp.kind === 'availability' ? ING[rp.target]?.name : <Link to={`/recipe/${rp.target}`}>{rp.target}</Link>}</td>
                  <td className="small">{rp.text || `${rp.shop}: Rs ${rp.price || '?'}, ${rp.inStock ? 'in stock' : 'out of stock'}`}</td>
                  <td className="small">{rp.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
