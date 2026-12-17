import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { ApplianceSummary, ConfirmDialog, IngredientPicker, PhoneSections, RecipeCard } from '../components/ui.jsx';
import { useMobileList } from '../lib/useMobileList.js';
import { useStore } from '../state/store.jsx';
import { APPLIANCES } from '../data/meta.js';
import { ING, SHOP } from '../data/ingredients.js';
import { matchRecipe, packLabel, rankMatches } from '../lib/recipeMath.js';

const QUICK = ['egg', 'bread', 'noodles', 'milk', 'tea', 'sugar', 'rice', 'onion', 'tomato', 'potato', 'banana', 'cheese', 'salt', 'oil'];

export default function Pantry() {
  const { pantry, appliances, togglePantry, toggleAppliance, setPantry, recipes, pantrySet, applianceSet, notify } = useStore();
  const { mobile, remember } = useMobileList();
  const [params, setParams] = useSearchParams();
  const [showTools, setShowTools] = useState(false);
  const tab = params.get('tab');
  const section = tab === 'shopping' ? 'shopping' : ['ready', 'almost'].includes(tab) ? 'recipes' : 'pantry';
  const view = tab === 'almost' ? 'almost' : 'ready';
  const selected = APPLIANCES.filter((a) => a.id !== 'none' && applianceSet.has(a.id));
  const [clearing, setClearing] = useState(false);
  const matches = useMemo(() => rankMatches(recipes, pantrySet, applianceSet), [recipes, pantrySet, applianceSet]);
  const ready = matches.filter((m) => m.status === 'ready');
  const almost = matches.filter((m) => m.status === 'almost');
  const choose = (key) => {
    const next = key === 'recipes' ? (section === 'recipes' ? view : !ready.length && almost.length ? 'almost' : 'ready') : key;
    setParams(next === 'pantry' ? {} : { tab: next }, { replace: true });
    if (mobile) window.scrollTo(0, 0);
  };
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
  // How many more recipes each appliance you don't have would open up.
  const unlocks = useMemo(() => Object.fromEntries(APPLIANCES.filter((a) => a.id !== 'none' && !applianceSet.has(a.id)).map((a) => {
    const withIt = new Set([...applianceSet, a.id]);
    return [a.id, recipes.filter((r) => r.appliances.includes(a.id) && matchRecipe(r, pantrySet, withIt)).length];
  })), [recipes, pantrySet, applianceSet]);
  const best = Object.entries(unlocks).sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="cook-page" onClickCapture={remember}>
      <div className="page-head"><Sprite name="pot" size={44} /><h1>What can I cook?</h1></div>

      {mobile && <PhoneSections label="Cook sections" current={section} onSelect={choose}
        sections={[['pantry', 'Pantry'], ['recipes', `Recipes (${ready.length + almost.length})`], ['shopping', 'Shopping']]} />}

      <div className="two-col">
        <div className="stack" hidden={mobile && section === 'shopping'}>
          <section className="pixel panel cook-tools" hidden={mobile && section !== 'pantry'}>
            {mobile ? (
              <ApplianceSummary controls="cook-appliances" selected={selected} expanded={showTools} onToggle={() => setShowTools(!showTools)} />
            ) : (
              <>
                <h2>Appliances</h2>
                <p className="small muted" style={{ marginTop: -6 }}>Tap the ones you have in your room.</p>
              </>
            )}
            <div className="appliance-grid" id="cook-appliances" hidden={mobile && !showTools}>
              {APPLIANCES.map((a) => {
                if (mobile && a.id === 'none') return null;
                const on = appliances.includes(a.id) || a.id === 'none';
                return (
                  <button key={a.id} type="button" className={`appliance ${on ? 'on' : ''}`} aria-pressed={on}
                    disabled={a.id === 'none'} title={a.id === 'none' ? 'Always included' : a.rulesNote ? 'Check your hostel rules' : undefined}
                    onClick={() => toggleAppliance(a.id)}>
                    <Sprite name={a.sprite} size={46} />
                    <span>{a.name}</span>
                    {a.id === 'none' ? <small>Always on</small>
                      : on ? <small>{a.rulesNote ? 'Check hostel rules' : 'You have it'}</small>
                        : <small>{unlocks[a.id] ? `+${unlocks[a.id]} recipe${unlocks[a.id] > 1 ? 's' : ''}` : mobile ? '' : a.blurb}</small>}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="pixel panel cook-shelf" hidden={mobile && section !== 'pantry'}>
            <div className="row between">
              <h2>Ingredients{mobile && ` (${pantry.length})`}</h2>
              {mobile && pantry.length > 0 && <button className="btn sm white" onClick={() => setClearing(true)}>Clear all</button>}
            </div>
            <IngredientPicker placeholder={mobile ? 'Search ingredients…' : undefined} exclude={pantry} onPick={(i) => { togglePantry(i.id); notify(`${i.name} added to pantry`, i.sprite); }} />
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
            {!mobile && pantry.length > 0 && <button className="btn sm white" style={{ marginTop: 10 }} onClick={() => setClearing(true)}>Clear all</button>}
            {clearing && (
              <ConfirmDialog title="Empty your pantry?" confirmLabel="Clear all" onCancel={() => setClearing(false)}
                onConfirm={() => { setPantry([]); setClearing(false); notify('Pantry cleared', 'pot'); }}>
                <p>All {pantry.length} ingredients come off your shelf. You can add them back any time.</p>
              </ConfirmDialog>
            )}
          </section>

          {mobile && section === 'pantry' && (
            <button className="btn red" onClick={() => choose(ready.length || almost.length ? 'recipes' : 'shopping')}>
              {ready.length ? `Cook now (${ready.length})` : almost.length ? `Almost there (${almost.length})` : 'See what to buy'} →
            </button>
          )}
          <section className="mobile-recipes" hidden={mobile && section !== 'recipes'}>
            <div className="tabs" role="tablist" aria-label="Recipe matches">
              <button role="tab" aria-selected={view === 'ready'} className={view === 'ready' ? 'on' : ''} onClick={() => choose('ready')}>
                Cook now ({ready.length})
              </button>
              <button role="tab" aria-selected={view === 'almost'} className={view === 'almost' ? 'on' : ''} onClick={() => choose('almost')}>
                Almost there ({almost.length})
              </button>
            </div>
            {mobile && view === 'almost' && shown.length > 0 && <p className="small muted">Just one or two ingredients missing.</p>}
            {shown.length ? (
              <div className="grid">{shown.map((m) => <RecipeCard key={m.recipe.id} recipe={m.recipe} match={m} />)}</div>
            ) : (
              <div className="empty pixel">
                <Sprite name={view === 'ready' ? 'egg' : 'tomato'} size={64} />
                <p>{view === 'ready'
                  ? (pantry.length ? 'No matches yet. Try adding a few more ingredients.' : 'Add ingredients to your pantry to find recipes.')
                  : 'Nothing is one or two items away right now.'}</p>
                <div className="row" style={{ justifyContent: 'center' }}>
                  {view === 'ready' && almost.length > 0 && <button type="button" className="btn" onClick={() => choose('almost')}>Almost there ({almost.length})</button>}
                  {mobile && <button type="button" className="btn white" onClick={() => choose('pantry')}>Edit pantry</button>}
                  {!mobile && best && best[1] > 0 && <button type="button" className="btn white" onClick={() => toggleAppliance(best[0])}>I have a {APPLIANCES.find((a) => a.id === best[0]).name.toLowerCase()}</button>}
                  <Link to="/explore" className="btn white">Browse all recipes</Link>
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="stack cook-shopping" hidden={mobile && section !== 'shopping'}>
          <section className="pixel panel">
            <h2>Worth buying</h2>
            {shopping.length === 0 && <p className="small muted">{matches.length ? 'You have everything for every recipe you can make. Nice.' : 'Add an appliance to see what to buy.'}</p>}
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
    </div>
  );
}
