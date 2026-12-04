import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { IngredientPicker, RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCES } from '../data/meta.js';
import { ING, SHOP } from '../data/ingredients.js';
import { rankMatches } from '../lib/recipeMath.js';

const QUICK = ['egg', 'bread', 'noodles', 'milk', 'tea', 'sugar', 'rice', 'onion', 'tomato', 'potato', 'banana', 'cheese', 'salt', 'oil'];

export default function Pantry() {
  const { pantry, appliances, togglePantry, toggleAppliance, setPantry, recipes, pantrySet, applianceSet, notify } = useStore();
  const [view, setView] = useState('ready');
  const matches = useMemo(() => rankMatches(recipes, pantrySet, applianceSet), [recipes, pantrySet, applianceSet]);
  const ready = matches.filter((m) => m.status === 'ready');
  const almost = matches.filter((m) => m.status === 'almost');
  const shopping = useMemo(() => {
    const map = new Map();
    // Weight items by how close they get you: completing an "almost" recipe counts more.
    matches.filter((m) => m.status !== 'ready').forEach((m) => m.missing.forEach((i) => {
      const cur = map.get(i.id) || { unlocks: [], score: 0 };
      cur.unlocks.push(m.recipe.title);
      cur.score += 1 / m.missing.length;
      map.set(i.id, cur);
    }));
    return [...map.entries()].map(([id, v]) => ({ ing: ING[id], ...v })).sort((a, b) => b.score - a.score);
  }, [matches]);
  const shown = view === 'ready' ? ready : almost;

  return (
    <>
      <h1 className="row" style={{ gap: 12 }}><Sprite name="pot" size={48} /> What can I cook?</h1>
      <p className="muted" style={{ maxWidth: 640 }}>Your pantry is saved to your account, so next time you only need to update what changed.</p>

      <div className="two-col" style={{ marginTop: 20 }}>
        <div className="stack">
          <section className="pixel panel">
            <h2><Sprite name="kettle" size={28} /> 1. My appliances</h2>
            <div className="appliance-grid">
              {APPLIANCES.map((a) => {
                const on = appliances.includes(a.id) || a.id === 'none';
                return (
                  <button key={a.id} type="button" className={`appliance ${on ? 'on' : ''}`} aria-pressed={on}
                    disabled={a.id === 'none'} title={a.id === 'none' ? 'No-appliance recipes are always shown' : undefined}
                    onClick={() => toggleAppliance(a.id)}>
                    <Sprite name={a.sprite} size={46} />
                    {a.name}
                    <small>{a.blurb}</small>
                  </button>
                );
              })}
            </div>
            <p className="hint">No-cook recipes always show. Only use appliances your hostel allows.</p>
          </section>

          <section className="pixel panel">
            <h2><Sprite name="hand" size={28} /> 2. My ingredients</h2>
            <IngredientPicker exclude={pantry} onPick={(i) => { togglePantry(i.id); notify(`${i.name} added to pantry`, i.sprite); }} />
            <div className="chips" style={{ margin: '12px 0' }}>
              <span className="small muted">Quick add:</span>
              {QUICK.filter((id) => !pantry.includes(id)).slice(0, 9).map((id) => (
                <button key={id} className="chip" onClick={() => togglePantry(id)}><Sprite name={ING[id].sprite} size={18} /> {ING[id].name}</button>
              ))}
            </div>
            <div className="pantry-shelf" aria-label="Your pantry">
              {pantry.length === 0 && <span className="muted small">Your shelf is empty. Search above to add items.</span>}
              {pantry.map((id) => ING[id] && (
                <span key={id} className="pantry-item">
                  <Sprite name={ING[id].sprite} size={26} /> {ING[id].name}
                  <button onClick={() => togglePantry(id)} aria-label={`Remove ${ING[id].name}`}>✕</button>
                </span>
              ))}
            </div>
            {pantry.length > 0 && <button className="btn white sm" style={{ marginTop: 12 }} onClick={() => setPantry([])}>Clear shelf</button>}
          </section>

          <section>
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={view === 'ready'} className={view === 'ready' ? 'on' : ''} onClick={() => setView('ready')}>
                Cook now ({ready.length})
              </button>
              <button role="tab" aria-selected={view === 'almost'} className={view === 'almost' ? 'on' : ''} onClick={() => setView('almost')}>
                Almost there ({almost.length})
              </button>
            </div>
            {shown.length ? (
              <div className="grid">{shown.map((m) => <RecipeCard key={m.recipe.id} recipe={m.recipe} match={m} />)}</div>
            ) : (
              <div className="empty pixel">
                <Sprite name={view === 'ready' ? 'egg' : 'tomato'} size={64} />
                <p>{view === 'ready' ? 'Nothing fully matches yet. Check "Almost there" or add more ingredients.' : 'No near-misses. Try adding an appliance!'}</p>
              </div>
            )}
          </section>
        </div>

        <aside className="stack" style={{ position: 'sticky', top: 86 }}>
          <section className="pixel panel">
            <h2><Sprite name="shop" size={28} /> Shopping list</h2>
            <p className="small muted">Buying these gets you closest to new recipes:</p>
            {shopping.length === 0 && <p className="small">Nothing to buy. You're all set!</p>}
            <ul className="ing-list">
              {shopping.slice(0, 8).map(({ ing, unlocks }) => {
                const best = [...ing.at].filter((a) => a.inStock).sort((a, b) => a.price - b.price)[0];
                return (
                  <li key={ing.id}>
                    <Sprite name={ing.sprite} size={28} />
                    <div>
                      <b>{ing.name}</b>
                      <div className="small muted">{best ? `${SHOP[best.shop].name} · ~Rs ${best.price}` : 'Not seen in stock recently'}</div>
                      <div className="small">Used in {unlocks.length} recipe{unlocks.length > 1 ? 's' : ''} you can almost make</div>
                    </div>
                    <button className="btn sm green have" onClick={() => { togglePantry(ing.id); notify(`Got ${ing.name}!`, ing.sprite); }} aria-label={`I bought ${ing.name}`}>Got it</button>
                  </li>
                );
              })}
            </ul>
            <Link to="/guide" className="btn white sm" style={{ marginTop: 10 }}>Open campus guide</Link>
          </section>
          <section className="pixel panel" style={{ background: 'var(--sky)' }}>
            <h3><Sprite name="sparkle" size={22} /> Tip</h3>
            <p className="small" style={{ margin: 0 }}>Results are ranked by match %, so full matches come first, then lower effort. Recipes needing an appliance you don't have never show up.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
