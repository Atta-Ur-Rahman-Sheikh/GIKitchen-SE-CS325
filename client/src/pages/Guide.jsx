import { useMemo, useState } from 'react';
import Sprite from '../pixel/Sprite.jsx';
import { Modal } from '../components/ui.jsx';
import NewIngredient from '../components/NewIngredient.jsx';
import { useStore } from '../state/store.jsx';
import { INGREDIENTS, SHOP, SHOPS } from '../data/ingredients.js';
import { daysAgo, packLabel } from '../lib/recipeMath.js';

function UpdateModal({ ing, onClose }) {
  const { report, notify } = useStore();
  const open = SHOPS.filter((s) => s.active !== false);
  const [shopId, setShopId] = useState(ing.at[0]?.shop || open[0]?.id || '');
  const [price, setPrice] = useState('');
  const [inStock, setInStock] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const current = ing.at.find((a) => a.shop === shopId);

  const submit = async (e) => {
    e.preventDefault();
    if (price !== '' && (!Number.isInteger(+price) || +price < 0 || +price > 100000)) return setError('Enter the price as a whole number of rupees.');
    if (price === '' && !current && inStock) return setError('Add the price you saw, since this shop has none on record.');
    setBusy(true);
    try {
      await report({ kind: 'availability', target: ing.id, shop: shopId, price: price === '' ? null : +price, inStock });
      notify('Thanks! A moderator will check it', 'coin');
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal label={`Update ${ing.name}`} onClose={onClose}>
      <h2 className="row" style={{ gap: 8 }}><Sprite name={ing.sprite} size={32} /> Update {ing.name}</h2>
      <form onSubmit={submit} noValidate>
        <label className="field"><span>Shop</span>
          <select value={shopId} onChange={(e) => { setShopId(e.target.value); setError(''); }}>{open.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          {current && <span className="hint">On record: Rs {current.price}, {current.inStock ? 'in stock' : 'out of stock'}, checked {daysAgo(current.confirmed)}</span>}
        </label>
        <label className="field"><span>Price you saw (Rs)</span>
          <input type="number" inputMode="numeric" min={0} value={price} onChange={(e) => { setPrice(e.target.value); setError(''); }}
            placeholder={current ? `Leave empty to keep Rs ${current.price}` : 'e.g. 85'} className={error ? 'invalid' : undefined} />
        </label>
        <fieldset className="field" style={{ border: 0, padding: 0 }}>
          <span>Stock</span>
          <div className="chips">
            <button type="button" className={`chip ${inStock ? 'on' : ''}`} aria-pressed={inStock} onClick={() => setInStock(true)}>In stock</button>
            <button type="button" className={`chip ${!inStock ? 'on' : ''}`} aria-pressed={!inStock} onClick={() => setInStock(false)}>Out of stock</button>
          </div>
        </fieldset>
        {error && <span className="field-error" role="alert"><Sprite name="tomato" size={14} /> {error}</span>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn green" disabled={busy}>{busy ? 'Sending…' : 'Send update'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Guide() {
  const { notify, togglePantry, pantry, requireLogin, catalog } = useStore();
  const [adding, setAdding] = useState(false);
  const shops = SHOPS.filter((s) => s.active !== false);
  const [q, setQ] = useState('');
  const [shop, setShop] = useState('');
  const [cat, setCat] = useState('');
  const [reporting, setReporting] = useState(null);
  const cats = [...new Set(INGREDIENTS.map((i) => i.cat))];
  const list = useMemo(() => INGREDIENTS.filter((i) => !i.always
    && (!q || i.name.toLowerCase().includes(q.toLowerCase()))
    && (!cat || i.cat === cat)
    && (!shop || i.at.some((a) => a.shop === shop))), [q, cat, shop, catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className="page-head"><Sprite name="shop" size={44} /><h1>Campus shops</h1></div>
      <p className="muted" style={{ marginTop: -8 }}>Prices are checked by students, so they can be a little off. Saw a different price? Update it below.</p>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', marginBottom: 28 }}>
        {shops.map((s) => (
          <button key={s.id} type="button" className={`pixel panel ${shop === s.id ? '' : ''}`} onClick={() => setShop(shop === s.id ? '' : s.id)}
            style={{ textAlign: 'left', cursor: 'pointer', border: 0, background: shop === s.id ? 'var(--butter)' : 'var(--paper)', padding: 14 }} aria-pressed={shop === s.id}>
            <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
              <Sprite name={s.sprite} size={40} />
              <div><b className="px" style={{ fontSize: '1.05rem' }}>{s.name}</b><div className="small muted">{[s.where, s.hours].filter(Boolean).join(' · ')}</div></div>
            </div>
          </button>
        ))}
      </div>

      <section className="pixel panel">
        <div className="row" style={{ marginBottom: 14 }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ingredients…" aria-label="Search ingredients" style={{ flex: 1, minWidth: 200 }} />
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category" style={{ width: 180 }}><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
          {shop && <button className="chip on" onClick={() => setShop('')}>{SHOP[shop]?.name} ✕</button>}
          <button type="button" className="btn sm white" onClick={() => requireLogin('add ingredients') && setAdding(true)}>+ Missing something?</button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>Item</th><th>Shop</th><th>Price</th><th>Checked</th><th>Stock</th><th /></tr></thead>
            <tbody>
              {list.map((i) => (i.at.length ? i.at : [null]).filter((a) => !shop || a?.shop === shop).map((a, idx, arr) => (
                <tr key={`${i.id}-${idx}`}>
                  {idx === 0 && (
                    <td rowSpan={arr.length}>
                      <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Sprite name={i.sprite} size={28} /> <b>{i.name}</b>{i.status === 'new' && <span className="tag mint mini" title="Added by a student, not checked yet">new</span>}</span>
                    </td>
                  )}
                  {a ? (
                    <>
                      <td>{SHOP[a.shop]?.name || a.shop}</td>
                      <td>Rs {a.price}{packLabel(i) && <span className="small muted"> / {packLabel(i)}</span>}</td>
                      <td className="small">{daysAgo(a.confirmed)}</td>
                      <td>{a.inStock ? <span className="stock-in">●</span> : <span className="stock-out">● Out</span>}</td>
                    </>
                  ) : <td colSpan={4} className="muted small">Unknown</td>}
                  {idx === 0 && (
                    <td rowSpan={arr.length} style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn sm white" onClick={() => requireLogin('send price updates') && setReporting(i)}>Update</button>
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

      {adding && <NewIngredient initialName={q} onClose={() => setAdding(false)} />}
      {reporting && <UpdateModal ing={reporting} onClose={() => setReporting(null)} />}
    </>
  );
}
