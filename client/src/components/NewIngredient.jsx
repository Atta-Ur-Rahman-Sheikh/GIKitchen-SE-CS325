import { useState } from 'react';
import Sprite from '../pixel/Sprite.jsx';
import { SPRITE_NAMES } from '../pixel/sprites.js';
import { SHOPS } from '../data/ingredients.js';
import { CATEGORIES, UNITS } from '../data/meta.js';
import { useStore } from '../state/store.jsx';
import { Modal } from './ui.jsx';

const NOT_FOOD = new Set(['trash', 'logo', 'ricecooker', 'kettle', 'sandwichmaker', 'pan', 'microwave', 'hand', 'flame', 'heart', 'star',
  'chefhat', 'camera', 'coin', 'clock', 'shop', 'sparkle']);
export const FOOD_SPRITES = SPRITE_NAMES.filter((n) => !NOT_FOOD.has(n));

const unitWord = (id) => UNITS.find((u) => u.id === id)?.name || id;
const plural = (w) => (w.endsWith('s') ? w : w.endsWith('ch') ? `${w}es` : `${w}s`);

/**
 * Lets any signed-in student add an ingredient that isn't listed. It can be used straight away;
 * moderators check new ones later. Calls onAdded(ingredient) when done.
 */
export default function NewIngredient({ initialName = '', onAdded, onClose }) {
  const { addIngredient, notify } = useStore();
  const shops = SHOPS.filter((s) => s.active !== false);
  const [f, setF] = useState({ name: initialName.trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()), category: '', unit: 'pc', sprite: 'packet', shop: '', price: '', packQty: '' });
  const [err, setErr] = useState({ msg: '', fields: {} });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { const v = e?.target ? e.target.value : e; setF((p) => ({ ...p, [k]: v })); setErr((x) => ({ ...x, fields: { ...x.fields, [k]: undefined } })); };

  const local = {};
  if (f.name.trim().length < 2) local.name = 'Give the ingredient a name.';
  if (!f.category) local.category = 'Pick a category.';
  if (f.shop && f.price === '') local.price = 'Add the price, or leave the shop empty.';
  if (f.price !== '' && !(Number(f.price) >= 0)) local.price = 'Price must be a number.';
  if (f.packQty !== '' && !(Number(f.packQty) > 0)) local.packQty = 'Must be above 0.';
  const fields = tried ? { ...local, ...Object.fromEntries(Object.entries(err.fields).filter(([, v]) => v)) } : {};

  const save = async (e) => {
    e.preventDefault();
    e.stopPropagation(); // the modal can sit inside another form (Add recipe); don't submit that one too
    setTried(true);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const ing = await addIngredient({
        name: f.name.trim(), category: f.category, unit: f.unit, sprite: f.sprite,
        shop: f.shop || null, price: f.price === '' ? null : Number(f.price), packQty: f.packQty === '' ? undefined : Number(f.packQty),
      });
      notify(`Added ${ing.name}. Thanks for helping!`, 'sparkle');
      onAdded?.(ing);
      onClose();
    } catch (ex) {
      setErr({ msg: ex.message, fields: ex.fields || {} });
      setBusy(false);
    }
  };

  const Err = ({ k }) => (fields[k] ? <span className="field-error"><Sprite name="tomato" size={14} /> {fields[k]}</span> : null);

  return (
    <Modal label="Add an ingredient" onClose={onClose}>
      <h2>Add an ingredient</h2>
      <p className="small muted" style={{ marginTop: -6 }}>Anyone can add one. It's ready to use now, and a moderator double-checks it later.</p>
      {err.msg && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {err.msg}</div>}
      <form onSubmit={save} noValidate>
        <label className="field"><span>Name</span>
          <input type="text" maxLength={40} value={f.name} onChange={set('name')} placeholder="e.g. Paneer" className={fields.name ? 'invalid' : undefined} autoFocus />
          <Err k="name" />
        </label>
        <div className="grid two-fields">
          <label className="field"><span>Category</span>
            <select value={f.category} onChange={set('category')} className={fields.category ? 'invalid' : undefined}>
              <option value="">Choose…</option>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <Err k="category" />
          </label>
          <label className="field"><span>Measured in</span>
            <select value={f.unit} onChange={set('unit')}>{UNITS.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          </label>
        </div>
        <div className="field"><span>Icon</span>
          <div className="icon-grid icon-grid-sm" role="radiogroup" aria-label="Icon">
            {FOOD_SPRITES.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={f.sprite === n} aria-label={n}
                className={`icon-btn ${f.sprite === n ? 'on' : ''}`} onClick={() => set('sprite')(n)}>
                <Sprite name={n} size={22} />
              </button>
            ))}
          </div>
        </div>
        <fieldset className="field soft-fieldset">
          <legend>Where to buy it <small className="muted">(optional)</small></legend>
          <div className="grid three-fields">
            <label className="field"><span>Shop</span>
              <select value={f.shop} onChange={set('shop')}>
                <option value="">Not sure</option>
                {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="field"><span>Price (Rs)</span>
              <input type="number" min="0" inputMode="numeric" value={f.price} onChange={set('price')} className={fields.price ? 'invalid' : undefined} />
              <Err k="price" />
            </label>
            <label className="field"><span>For how many {plural(unitWord(f.unit))}</span>
              <input type="number" min="0" step="any" inputMode="decimal" value={f.packQty} onChange={set('packQty')} placeholder="1" className={fields.packQty ? 'invalid' : undefined} />
              <Err k="packQty" />
            </label>
          </div>
        </fieldset>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn white" onClick={onClose}>Cancel</button>
          <button className="btn red" disabled={busy}>{busy ? 'Adding…' : 'Add ingredient'}</button>
        </div>
      </form>
    </Modal>
  );
}
