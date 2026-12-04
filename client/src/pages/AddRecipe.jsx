import { useState } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { EffortFlames, IngredientPicker } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCES, MEAL_TYPES, TAGS } from '../data/meta.js';
import { ING } from '../data/ingredients.js';
import { costPerServing, effortIndex } from '../lib/recipeMath.js';

const COVERS = ['pot', 'noodles', 'rice', 'egg', 'bread', 'cheese', 'tea', 'chocolate', 'daal', 'potato', 'banana', 'apple', 'drumstick', 'chilli', 'tomato', 'oats'];
const COLOURS = ['#ffe9a8', '#ffe0d6', '#d8f0d0', '#cfe8f5', '#e6dcf5', '#f3dcc0'];

const blank = () => ({
  title: '', desc: '', meal: 'Dinner', prep: 5, cook: 10, servings: 1, appliances: ['kettle'], utensils: '',
  ingredients: [], steps: [{ text: '', tip: '', photo: null }], tags: [], notes: '', sprite: 'pot', colour: COLOURS[0], skill: 1, cleanup: 1,
});

export default function AddRecipe() {
  const { submitRecipe, notify, submitted } = useStore();
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState([]);
  const [sent, setSent] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (k, v) => setF((p) => ({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] }));
  const setIng = (idx, patch) => set('ingredients', f.ingredients.map((x, i) => (i === idx ? { ...x, ...patch } : x)));
  const setStep = (idx, patch) => set('steps', f.steps.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  const preview = { ...f, steps: f.steps.filter((s) => s.text.trim()), ingredients: f.ingredients.filter((i) => i.qty > 0) };
  const effort = effortIndex({ ...preview, steps: preview.steps.length ? preview.steps : [{}] });

  const submit = (e) => {
    e.preventDefault();
    const errs = [];
    if (f.title.trim().length < 3) errs.push('Give your recipe a name.');
    if (!f.ingredients.length) errs.push('Add at least one ingredient.');
    if (!preview.steps.length) errs.push('Write at least one step.');
    if (!f.appliances.length) errs.push('Pick an appliance (or "No appliance").');
    setErrors(errs);
    if (errs.length) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    submitRecipe({
      ...preview,
      id: `${f.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now().toString(36)}`,
      utensils: f.utensils.split(',').map((u) => u.trim()).filter(Boolean),
      prep: +f.prep, cook: +f.cook, servings: +f.servings,
      steps: preview.steps.map((s) => ({ text: s.text.trim(), tip: s.tip.trim() || undefined, photo: s.photo || undefined })),
    });
    setSent(true);
    notify('Sent to moderators!', 'sparkle');
  };

  if (sent) {
    return (
      <div className="empty pixel" style={{ maxWidth: 620, margin: '20px auto' }}>
        <Sprite name="sparkle" size={90} className="float" />
        <h1>Recipe submitted!</h1>
        <p>A student moderator will review it before it goes live, usually within a day. You'll see its status on your profile.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link to="/me" className="btn">View my recipes ({submitted.length})</Link>
          <button className="btn white" onClick={() => { setF(blank()); setSent(false); }}>Add another</button>
        </div>
      </div>
    );
  }

  return (
    <>
      <h1 className="row" style={{ gap: 12 }}><Sprite name="sparkle" size={48} /> Share a recipe</h1>
      <p className="muted" style={{ maxWidth: 640 }}>Teach the next batch your hostel hacks. Write it in your own words. Recipes are checked by a moderator before they're published.</p>
      {errors.length > 0 && (
        <div className="notice" role="alert" style={{ marginBottom: 16 }}>
          <Sprite name="tomato" size={22} />
          <ul style={{ margin: 0, paddingLeft: 18 }}>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      <form className="two-col" onSubmit={submit} style={{ marginTop: 16 }}>
        <div className="stack">
          <section className="pixel panel">
            <h2>The basics</h2>
            <label className="field"><span>Recipe name *</span><input type="text" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Kettle Masala Oats" /></label>
            <label className="field"><span>Short description</span><textarea value={f.desc} onChange={(e) => set('desc', e.target.value)} placeholder="Why should someone try it?" /></label>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 12 }}>
              <label className="field"><span>Meal</span><select value={f.meal} onChange={(e) => set('meal', e.target.value)}>{MEAL_TYPES.map((m) => <option key={m}>{m}</option>)}</select></label>
              <label className="field"><span>Prep (min)</span><input type="number" min={0} max={180} value={f.prep} onChange={(e) => set('prep', e.target.value)} /></label>
              <label className="field"><span>Cook (min)</span><input type="number" min={0} max={240} value={f.cook} onChange={(e) => set('cook', e.target.value)} /></label>
              <label className="field"><span>Portions</span><input type="number" min={1} max={12} value={f.servings} onChange={(e) => set('servings', e.target.value)} /></label>
            </div>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label className="field"><span>Skill needed</span>
                <select value={f.skill} onChange={(e) => set('skill', +e.target.value)}><option value={1}>Beginner</option><option value={2}>Some practice</option><option value={3}>Confident cook</option></select>
              </label>
              <label className="field"><span>Cleanup</span>
                <select value={f.cleanup} onChange={(e) => set('cleanup', +e.target.value)}><option value={1}>One mug or bowl</option><option value={2}>A few things</option><option value={3}>Big cleanup</option></select>
              </label>
            </div>
          </section>

          <section className="pixel panel">
            <h2>Appliances & utensils</h2>
            <div className="appliance-grid">
              {APPLIANCES.map((a) => (
                <button type="button" key={a.id} className={`appliance ${f.appliances.includes(a.id) ? 'on' : ''}`} aria-pressed={f.appliances.includes(a.id)} onClick={() => toggle('appliances', a.id)}>
                  <Sprite name={a.sprite} size={38} />{a.name}
                </button>
              ))}
            </div>
            <label className="field" style={{ marginTop: 14 }}><span>Utensils</span><input type="text" value={f.utensils} onChange={(e) => set('utensils', e.target.value)} placeholder="Mug, spoon, plate to cover (separate with commas)" /></label>
          </section>

          <section className="pixel panel">
            <h2>Ingredients *</h2>
            <IngredientPicker exclude={f.ingredients.map((i) => i.id)} placeholder="Search and add an ingredient…" onPick={(i) => set('ingredients', [...f.ingredients, { id: i.id, qty: i.unit === 'g' || i.unit === 'ml' ? 100 : 1, note: '', optional: false }])} />
            <p className="hint">Can't find it? Ingredients you add are reviewed and added to the campus guide.</p>
            <ul className="ing-list" style={{ marginTop: 10 }}>
              {f.ingredients.map((i, idx) => {
                const ing = ING[i.id];
                return (
                  <li key={i.id} style={{ flexWrap: 'wrap' }}>
                    <Sprite name={ing.sprite} size={30} />
                    <b style={{ minWidth: 110 }}>{ing.name}</b>
                    <input type="number" min={0} step="0.25" value={i.qty} onChange={(e) => setIng(idx, { qty: +e.target.value })} style={{ width: 84, padding: '6px 8px' }} aria-label={`${ing.name} quantity`} />
                    <span className="small">{ing.unit === 'pc' ? 'pcs' : ing.unit}</span>
                    <input type="text" value={i.note} onChange={(e) => setIng(idx, { note: e.target.value })} placeholder="note, e.g. chopped" style={{ flex: 1, minWidth: 120, padding: '6px 8px' }} aria-label={`${ing.name} note`} />
                    <label className="small row" style={{ gap: 4 }}><input type="checkbox" checked={i.optional} onChange={(e) => setIng(idx, { optional: e.target.checked })} /> optional</label>
                    <button type="button" className="btn sm white" onClick={() => set('ingredients', f.ingredients.filter((_, j) => j !== idx))} aria-label={`Remove ${ing.name}`}>✕</button>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="pixel panel">
            <h2>Steps *</h2>
            {f.steps.map((s, idx) => (
              <div key={idx} className="step-edit">
                <span className="num">{idx + 1}</span>
                <div>
                  <textarea value={s.text} onChange={(e) => setStep(idx, { text: e.target.value })} placeholder={idx === 0 ? 'e.g. Boil water in the kettle…' : 'Next step…'} aria-label={`Step ${idx + 1}`} style={{ minHeight: 60 }} />
                  <input type="text" value={s.tip} onChange={(e) => setStep(idx, { tip: e.target.value })} placeholder="Optional tip or note for this step" style={{ marginTop: 6, padding: '6px 10px' }} aria-label={`Tip for step ${idx + 1}`} />
                  <div className="row" style={{ marginTop: 6 }}>
                    <label className="upload"><Sprite name="camera" size={16} /> {s.photo ? 'Change photo' : 'Step photo (optional)'}
                      <input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) { const r = new FileReader(); r.onload = () => setStep(idx, { photo: r.result }); r.readAsDataURL(file); } }} />
                    </label>
                    {s.photo && <img src={s.photo} alt="" className="thumb" />}
                  </div>
                </div>
                <button type="button" className="btn sm white" disabled={f.steps.length === 1} onClick={() => set('steps', f.steps.filter((_, j) => j !== idx))} aria-label={`Remove step ${idx + 1}`}>✕</button>
              </div>
            ))}
            <button type="button" className="btn white" onClick={() => set('steps', [...f.steps, { text: '', tip: '', photo: null }])}>+ Add step</button>
          </section>

          <section className="pixel panel">
            <h2>Tags & notes</h2>
            <div className="chips">
              {TAGS.map((t) => <button type="button" key={t} className={`chip ${f.tags.includes(t) ? 'on' : ''}`} aria-pressed={f.tags.includes(t)} onClick={() => toggle('tags', t)}>#{t}</button>)}
            </div>
            <label className="field" style={{ marginTop: 14 }}><span>Cook's notes</span><textarea value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Variations, swaps, things that went wrong the first time…" /></label>
          </section>
        </div>

        <aside className="stack" style={{ position: 'sticky', top: 86 }}>
          <section className="pixel panel">
            <h2>Card preview</h2>
            <div style={{ background: f.colour, border: '3px solid var(--ink)', height: 130, display: 'grid', placeItems: 'center' }}>
              <Sprite name={f.sprite} size={84} />
            </div>
            <h3 style={{ marginTop: 10 }}>{f.title || 'Your recipe name'}</h3>
            <div className="card-meta">
              <span><Sprite name="clock" size={16} /> {(+f.prep || 0) + (+f.cook || 0)} min</span>
              <span><Sprite name="coin" size={16} /> Rs {f.ingredients.length ? costPerServing({ ...preview, servings: +f.servings || 1 }) : 0}/serving</span>
            </div>
            <div className="row" style={{ marginTop: 6 }}><EffortFlames score={effort.score} size={16} /> <span className="small">{effort.label}</span></div>
            <p className="small px" style={{ marginTop: 14 }}>Cover icon</p>
            <div className="chips">
              {COVERS.map((c) => (
                <button type="button" key={c} className={`chip ${f.sprite === c ? 'on' : ''}`} style={{ padding: 3 }} onClick={() => set('sprite', c)} aria-label={`Cover ${c}`}><Sprite name={c} size={26} /></button>
              ))}
            </div>
            <p className="small px" style={{ marginTop: 10 }}>Colour</p>
            <div className="chips">
              {COLOURS.map((c) => <button type="button" key={c} className={`chip ${f.colour === c ? 'on' : ''}`} style={{ background: c, width: 34, height: 30 }} onClick={() => set('colour', c)} aria-label={`Colour ${c}`} />)}
            </div>
          </section>
          <button className="btn red" style={{ width: 'calc(100% - 6px)' }}><Sprite name="sparkle" size={22} /> Submit for review</button>
          <p className="hint center">Effort and cost are calculated automatically.</p>
        </aside>
      </form>
    </>
  );
}
