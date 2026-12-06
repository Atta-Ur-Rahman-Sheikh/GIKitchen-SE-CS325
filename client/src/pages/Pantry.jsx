import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { IngredientPicker, RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCES } from '../data/meta.js';
import { ING, SHOP } from '../data/ingredients.js';
import { packLabel, rankMatches } from '../lib/recipeMath.js';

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
    return [...map.entries()].filter(([id]) => ING[id]).map(([id, v]) => ({ ing: ING[id], ...v })).sort((a, b) => b.score - a.score);
  }, [matches]);
  const shown = view === 'ready' ? ready : almost;

  return (
    <>
      <div className="page-head"><Sprite name="pot" size={44} /><h1>What can I cook?</h1></div>

      <div className="two-col">
        <div className="stack">
          <section className="pixel panel">
            <h2>Appliances</h2>
            <div className="appliance-grid">
              {APPLIANCES.map((a) => {
                const on = appliances.includes(a.id) || a.id === 'none';
                return (
                  <button key={a.id} type="button" className={`appliance ${on ? 'on' : ''}`} aria-pressed={on}
                    disabled={a.id === 'none'} title={a.id === 'none' ? 'Always included' : a.rulesNote ? 'Check your hostel rules' : undefined}
                    onClick={() => toggleAppliance(a.id)}>
                    <Sprite name={a.sprite} size={46} />
                    {a.name}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="pixel panel">
            <h2>Ingredients</h2>
            <IngredientPicker exclude={pantry} onPick={(i) => { togglePantry(i.id); notify(`${i.name} added to pantry`, i.sprite); }} />
            <div className="chips" style={{ margin: '12px 0' }}>
              {QUICK.filter((id) => ING[id] && !pantry.includes(id)).slice(0, 6).map((id) => (
                <button key={id} className="chip" onClick={() => togglePantry(id)}>+ {ING[id].name}</button>
              ))}
            </div>
            <div className="pantry-shelf" aria-label="Your pantry">
              {pantry.length === 0 && <span className="muted small">Empty shelf</span>}
              {pantry.map((id) => ING[id] && (
                <span key={id} className="pantry-item">
                  <Sprite name={ING[id].sprite} size={26} /> {ING[id].name}
                  <button onClick={() => togglePantry(id)} aria-label={`Remove ${ING[id].name}`}>✕</button>
                </span>
              ))}
            </div>
            {pantry.length > 0 && <button className="btn sm white" style={{ marginTop: 10 }} onClick={() => setPantry([])}>Clear all</button>}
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
                <p>{view === 'ready' ? 'Nothing yet. Add a few more ingredients.' : 'Nothing close. Try adding an appliance.'}</p>
              </div>
            )}
          </section>
        </div>

        <aside className="stack" style={{ position: 'sticky', top: 86 }}>
          <section className="pixel panel">
            <h2>Worth buying</h2>
            {shopping.length === 0 && <p className="small muted">Nothing needed.</p>}
            <ul className="ing-list">
              {shopping.slice(0, 5).map(({ ing, unlocks }) => {
                const best = [...ing.at].filter((a) => a.inStock).sort((a, b) => a.price - b.price)[0];
                const per = packLabel(ing) ? ` for ${packLabel(ing)}` : '';
                return (
                  <li key={ing.id}>
                    <Sprite name={ing.sprite} size={28} />
                    <div>
                      <b>{ing.name}</b>
                      <div className="small muted">{best ? `${SHOP[best.shop]?.name} · Rs ${best.price}${per}` : ing.at.length ? 'Out of stock for now' : 'No shop price yet'} · {unlocks.length} recipe{unlocks.length > 1 ? 's' : ''}</div>
                    </div>
                    <button className="btn sm green have" onClick={() => { togglePantry(ing.id); notify(`Got ${ing.name}!`, ing.sprite); }} aria-label={`I bought ${ing.name}`}>Got it</button>
                  </li>
                );
              })}
            </ul>
            <Link to="/guide" className="btn sm white" style={{ marginTop: 10 }}><Sprite name="shop" size={16} /> All shops and prices</Link>
          </section>
        </aside>
      </div>
    </>
  );
}
