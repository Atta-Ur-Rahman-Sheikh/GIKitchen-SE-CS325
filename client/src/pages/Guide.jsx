import { useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Modal } from '../components/ui.jsx';
import NewIngredient from '../components/NewIngredient.jsx';
import { useStore } from '../state/store.jsx';
import { INGREDIENTS, SHOP, SHOPS } from '../data/ingredients.js';
import { daysAgo, packLabel } from '../lib/recipeMath.js';

function UpdateModal({ ing, initialShop, onClose }) {
  const { report, notify } = useStore();
  const open = SHOPS.filter((s) => s.active !== false);
  const [shopId, setShopId] = useState(initialShop || ing.at[0]?.shop || open[0]?.id || '');
  const [price, setPrice] = useState('');
  const [inStock, setInStock] = useState(() => ing.at.find((row) => row.shop === shopId)?.inStock ?? true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const current = ing.at.find((a) => a.shop === shopId);

  const submit = async (e) => {
    e.preventDefault();
    if (busy || !shopId) return;
    if (e.currentTarget.elements.price.validity.badInput || (price !== '' && (!Number.isInteger(+price) || +price < 0 || +price > 100000))) {
      return setError('Enter whole rupees from 0 to 100,000.');
    }
    if (price === '' && !current) return setError('Add the price you saw, since this shop has none on record.');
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
    <Modal label={`Update ${ing.name}`} onClose={onClose} busy={busy}>
      <h2 className="row" style={{ gap: 8 }}><Sprite name={ing.sprite} size={32} /> Update {ing.name}</h2>
      <form className="price-update" onSubmit={submit} noValidate>
        <label className="field"><span>Shop</span>
          <select disabled={busy} value={shopId} onChange={(e) => { const next = e.target.value;
            setShopId(next);
            setPrice('');
            setInStock(ing.at.find((row) => row.shop === next)?.inStock ?? true);
            setError(''); }}>{open.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          {current && <span className="hint">On record: Rs {current.price}, {current.inStock ? 'in stock' : 'out of stock'}, checked {daysAgo(current.confirmed)}</span>}
        </label>
        <label className="field"><span>Price in Rs{packLabel(ing) && ` for ${packLabel(ing)}`}</span>
          <input type="number" name="price" inputMode="numeric" min={0} max={100000} step="1" disabled={busy} value={price} aria-invalid={!!error} aria-describedby={error ? 'price-error' : undefined} onChange={(e) => { setPrice(e.target.value); setError(''); }}
            placeholder={current ? `Keep Rs ${current.price}` : 'e.g. 85'} className={error ? 'invalid' : undefined} />
        </label>
        <fieldset disabled={busy} className="field" style={{ border: 0, padding: 0 }}>
          <legend>Stock</legend>
          <div className="chips">
            <button type="button" className={`chip ${inStock ? 'on' : ''}`} aria-pressed={inStock} onClick={() => setInStock(true)}>In stock</button>
            <button type="button" className={`chip ${!inStock ? 'on' : ''}`} aria-pressed={!inStock} onClick={() => setInStock(false)}>Out of stock</button>
          </div>
        </fieldset>
        {error && <span className="field-error" id="price-error" role="alert">{error}</span>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn green" disabled={busy || !shopId}>{busy ? 'Sending…' : 'Send update'}</button>
        </div>
      </form>
    </Modal>
  );
}


const narrow = window.matchMedia('(max-width: 800px)');
function watchWidth(listener) {
  narrow.addEventListener('change', listener);
  return () => narrow.removeEventListener('change', listener);
}

const PAGE_SIZE = 12;

export default function Guide() {
  const { notify, togglePantry, pantry, requireLogin } = useStore();
  const mobile = useSyncExternalStore(watchWidth, () => narrow.matches);
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [info, setInfo] = useState(false);
  const [reporting, setReporting] = useState(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const filters = useRef(null);
  const shops = SHOPS.filter((s) => s.active !== false);
  const items = INGREDIENTS.filter((i) => !i.always);
  const cats = [...new Set(items.map((i) => i.cat))].sort();
  const q = params.get('q') || '';
  const query = q.trim().toLowerCase();
  const exact = items.find((i) => i.name.toLowerCase() === query);
  const shop = shops.find((s) => s.id === params.get('shop'))?.id || '';
  const cat = cats.includes(params.get('cat')) ? params.get('cat') : '';
  const inStock = params.get('stock') === '1';
  const filtered = !!(q || shop || cat || inStock);

  const change = (values) => {
    setParams(Object.fromEntries(Object.entries(values).filter(([, v]) => v)), { replace: true });
    setLimit(PAGE_SIZE);
    if (mobile && filters.current?.getBoundingClientRect().top <= 90) window.scrollTo(0, 0);
  };
  const filter = (key, value) => change({ q, shop, cat, stock: inStock ? '1' : '', [key]: value });
  const list = [];
  for (const ing of items) {
    if (!ing.name.toLowerCase().includes(query) || (cat && ing.cat !== cat)) continue;
    const offers = ing.at.filter((a) => (!shop || a.shop === shop) && (!inStock || a.inStock));
    if (!offers.length && (shop || inStock)) continue;
    offers.sort((a, b) => Number(b.inStock) - Number(a.inStock) || a.price - b.price);
    list.push({ ing, offers: offers.length ? offers : [null] });
  }

  const pantryButton = (ing) => {
    const have = pantry.includes(ing.id);
    return (
      <button type="button" className={`btn sm ${have ? 'green' : ''}`} aria-pressed={have}
        aria-label={`${have ? 'Remove' : 'Add'} ${ing.name} ${have ? 'from' : 'to'} pantry`}
        onClick={() => {
          togglePantry(ing.id);
          notify(have ? `Removed ${ing.name}` : `${ing.name} added to pantry`, ing.sprite);
        }}>{have ? '✓ Have' : '+ Pantry'}</button>
    );
  };
  const updateButton = (ing, offer) => shops.length > 0 && (
    <button type="button" className="btn sm white"
      aria-label={offer ? `Update ${ing.name} at ${SHOP[offer.shop]?.name}` : `Add price for ${ing.name}`}
      onClick={() => requireLogin('send price updates') && setReporting({ ing, initialShop: offer?.shop })}>
      {offer ? 'Update' : 'Add price'}
    </button>
  );
  const itemName = (ing) => (
    <span className="guide-name">
      <Sprite name={ing.sprite} size={28} />
      <b>{ing.name}{ing.status === 'new' && <span className="tag mint mini">new</span>}</b>
    </span>
  );
  const shopButtons = shops.map((s) => (
    <button key={s.id} type="button" className="pixel guide-shop" aria-pressed={shop === s.id}
      onClick={() => { filter('shop', shop === s.id ? '' : s.id); setInfo(false); }}>
      <Sprite name={s.sprite} size={36} />
      <span><b>{s.name}</b><span className="small muted">{[s.where, s.hours].filter(Boolean).join(' · ')}</span></span>
    </button>
  ));
  const add = () => requireLogin('add ingredients') && setAdding(true);
  return (
    <div className={mobile ? 'guide guide-mobile' : 'guide'}>
      <div className="page-head">
        <Sprite name="shop" size={mobile ? 30 : 44} /><h1>Campus shops</h1>
        {mobile && shops.length > 0 && <button className="btn sm white" onClick={() => setInfo(true)}>Shop info</button>}
      </div>
      <p className="muted guide-note">Student-checked prices may vary.</p>
      {!mobile && <div className="grid guide-shops">{shopButtons}</div>}
      {!shops.length && <p role="status">No shops are listed right now.</p>}
      <section className={mobile ? 'guide-results' : 'pixel panel'}>
        <div className="guide-filters" ref={filters}>
          <div className="guide-search">
            <input type="search" value={q} onChange={(e) => filter('q', e.target.value)} placeholder="Search ingredients…" aria-label="Search ingredients" />
            {mobile && <button className="btn sm white" aria-label="Add ingredient" onClick={add}>+ Add</button>}
          </div>
          {mobile && <select value={shop} onChange={(e) => filter('shop', e.target.value)} aria-label="Shop">
            <option value="">All shops</option>
            {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>}
          <select value={cat} onChange={(e) => filter('cat', e.target.value)} aria-label="Category">
            <option value="">{mobile ? 'Category' : 'All categories'}</option>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
          {!mobile && shop && <button className="chip on" onClick={() => filter('shop', '')}>{SHOP[shop].name} ✕</button>}
          {!mobile && <button className="btn sm white" onClick={add}>+ Add ingredient</button>}
        </div>
        {mobile && shop && <p className="guide-location small"><b>{SHOP[shop].name}</b> {[SHOP[shop].where, SHOP[shop].hours].filter(Boolean).join(' · ')}</p>}
        <div className="guide-meta">
          <span role="status">{list.length} {list.length === 1 ? 'item' : 'items'}</span>
          <label><input type="checkbox" checked={inStock} onChange={(e) => filter('stock', e.target.checked ? '1' : '')} /> In stock only</label>
          {filtered && <button className="text-btn" onClick={() => change({})}>Clear</button>}
        </div>
        {!list.length ? (
          <div className="empty pixel">
            <h2>No matches</h2>
            <p>{shop || cat || inStock ? 'Try searching across all shops and categories.' : 'Try a different name or add a missing ingredient.'}</p>
            {(shop || cat || inStock) && <button className="btn" onClick={() => change({ q })}>Search all</button>}
            {exact && shop && !exact.at.some((a) => a.shop === shop)
              ? <button className="btn white" onClick={() => requireLogin('send price updates') && setReporting({ ing: exact, initialShop: shop })}>Add price here</button>
              : !exact && <button className="btn white" onClick={add}>Add ingredient</button>}
          </div>
        ) : mobile ? (
          <>
            <div className="guide-list">
              {list.slice(0, limit).map(({ ing, offers }) => (
                <article className="pixel guide-item" key={ing.id}>
                  <header>{itemName(ing)}{pantryButton(ing)}</header>
                  {offers.map((a) => (
                    <div className="guide-offer" key={a?.shop || 'unknown'}>
                      {a ? <>
                        <b>{SHOP[a.shop]?.name || a.shop}</b>
                        <strong>Rs {a.price}{packLabel(ing) && <small> / {packLabel(ing)}</small>}</strong>
                        <span className="small muted"><b className={a.inStock ? 'stock-in' : 'stock-out'}>{a.inStock ? 'In stock' : 'Out of stock'}</b> <span className="guide-checked">Checked {daysAgo(a.confirmed)}</span></span>
                      </> : <span className="muted">No price yet</span>}
                      {updateButton(ing, a)}
                    </div>
                  ))}
                </article>
              ))}
            </div>
            <div className="guide-more">
              {limit < list.length && <button className="btn" onClick={() => setLimit(limit + PAGE_SIZE)}>Show more ({list.length - limit})</button>}
              {list.length > 4 && <button className="btn white sm" onClick={() => window.scrollTo(0, 0)}>Back to top</button>}
            </div>
          </>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Item</th><th>Shop</th><th>Price</th><th>Checked</th><th>Stock</th><th>Actions</th></tr></thead>
              <tbody>
                {list.map(({ ing, offers }) => offers.map((a, idx) => (
                  <tr key={`${ing.id}-${a?.shop}`}>
                    {idx === 0 && <td rowSpan={offers.length}>{itemName(ing)}</td>}
                    {a ? <>
                      <td>{SHOP[a.shop]?.name || a.shop}</td>
                      <td>Rs {a.price}{packLabel(ing) && <span className="small muted"> / {packLabel(ing)}</span>}</td>
                      <td className="small">{daysAgo(a.confirmed)}</td>
                      <td className={a.inStock ? 'stock-in' : 'stock-out'}>{a.inStock ? 'In stock' : 'Out of stock'}</td>
                    </> : <td colSpan={4} className="muted small">No price yet</td>}
                    <td><div className="guide-buttons">{updateButton(ing, a)}{idx === 0 && pantryButton(ing)}</div></td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {info && <Modal label="Shop info" onClose={() => setInfo(false)}>
        <h2>Shop info</h2>
        <p className="small muted">Choose a shop to see its prices.</p>
        <div className="guide-shops grid">{shopButtons}</div>
      </Modal>}
      {adding && <NewIngredient initialName={q.trim()} onAdded={(ing) => change({ q: ing.name })} onClose={() => setAdding(false)} />}
      {reporting && <UpdateModal {...reporting} onClose={() => setReporting(null)} />}
    </div>
  );
}
