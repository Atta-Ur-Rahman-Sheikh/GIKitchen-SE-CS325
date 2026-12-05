import { useMemo, useState } from 'react';
import Sprite from '../pixel/Sprite.jsx';
import { Modal } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { INGREDIENTS, SHOP, SHOPS } from '../data/ingredients.js';
import { daysAgo } from '../lib/recipeMath.js';

export default function Guide() {
  const { report, notify, togglePantry, pantry } = useStore();
  const [q, setQ] = useState('');
  const [shop, setShop] = useState('');
  const [cat, setCat] = useState('');
  const [reporting, setReporting] = useState(null);
  const cats = [...new Set(INGREDIENTS.map((i) => i.cat))];
  const list = useMemo(() => INGREDIENTS.filter((i) => !i.always
    && (!q || i.name.toLowerCase().includes(q.toLowerCase()))
    && (!cat || i.cat === cat)
    && (!shop || i.at.some((a) => a.shop === shop))), [q, cat, shop]);

  return (
    <>
      <div className="page-head"><Sprite name="shop" size={44} /><h1>Campus shops</h1></div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', marginBottom: 28 }}>
        {SHOPS.map((s) => (
          <button key={s.id} type="button" className={`pixel panel ${shop === s.id ? '' : ''}`} onClick={() => setShop(shop === s.id ? '' : s.id)}
            style={{ textAlign: 'left', cursor: 'pointer', border: 0, background: shop === s.id ? 'var(--butter)' : 'var(--paper)', padding: 14 }} aria-pressed={shop === s.id}>
            <div className="row" style={{ gap: 10 }}>
              <Sprite name={s.sprite} size={40} />
              <div><b className="px" style={{ fontSize: '1.05rem' }}>{s.name}</b><div className="small muted">{s.hours}</div></div>
            </div>
          </button>
        ))}
      </div>

      <section className="pixel panel">
        <div className="row" style={{ marginBottom: 14 }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ingredients…" aria-label="Search ingredients" style={{ flex: 1, minWidth: 200 }} />
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category" style={{ width: 180 }}><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
          {shop && <button className="chip on" onClick={() => setShop('')}>{SHOP[shop].name} ✕</button>}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Item</th><th>Shop</th><th>Price</th><th>Checked</th><th>Stock</th><th /></tr></thead>
            <tbody>
              {list.map((i) => (i.at.length ? i.at : [null]).filter((a) => !shop || a?.shop === shop).map((a, idx, arr) => (
                <tr key={`${i.id}-${idx}`}>
                  {idx === 0 && (
                    <td rowSpan={arr.length}>
                      <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Sprite name={i.sprite} size={28} /> <b>{i.name}</b></span>
                    </td>
                  )}
                  {a ? (
                    <>
                      <td>{SHOP[a.shop].name}</td>
                      <td>Rs {a.price}{i.pack.qty > 1 && <span className="small muted"> / {i.pack.qty} {i.unit === 'pc' ? 'pcs' : i.unit}</span>}</td>
                      <td className="small">{daysAgo(a.confirmed)}</td>
                      <td>{a.inStock ? <span className="stock-in">●</span> : <span className="stock-out">● Out</span>}</td>
                    </>
                  ) : <td colSpan={4} className="muted small">Unknown</td>}
                  {idx === 0 && (
                    <td rowSpan={arr.length} style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn sm white" onClick={() => setReporting(i)}>Update</button>
                      <button className="btn sm" onClick={() => { togglePantry(i.id); notify(pantry.includes(i.id) ? `Removed ${i.name}` : `${i.name} added to pantry`, i.sprite); }}>
                        {pantry.includes(i.id) ? '✓ Have' : '+ Pantry'}
                      </button>
                    </td>
                  )}
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </section>

      {reporting && (
        <Modal label="Update availability" onClose={() => setReporting(null)}>
          <h2 className="row" style={{ gap: 8 }}><Sprite name={reporting.sprite} size={32} /> Update {reporting.name}</h2>
          <form onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            report({ kind: 'availability', target: reporting.id, shop: fd.get('shop'), price: fd.get('price'), inStock: fd.get('stock') === 'in' });
            setReporting(null);
            notify('Thanks! Sent for review', 'coin');
          }}>
            <label className="field"><span>Shop</span><select name="shop">{SHOPS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label className="field"><span>Price you saw (Rs)</span><input type="number" name="price" min={0} placeholder="e.g. 85" /></label>
            <fieldset className="field" style={{ border: 0, padding: 0 }}>
              <span>Stock</span>
              <label className="row small" style={{ gap: 6 }}><input type="radio" name="stock" value="in" defaultChecked /> In stock</label>
              <label className="row small" style={{ gap: 6 }}><input type="radio" name="stock" value="out" /> Out of stock</label>
            </fieldset>
            <button className="btn green">Send update</button>
          </form>
        </Modal>
      )}
    </>
  );
}
