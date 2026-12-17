import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { ApplianceSummary, EffortFlames, IngredientPicker, Lightbox, LoginPrompt, PhoneSections } from '../components/ui.jsx';
import { usePhone } from '../lib/useMobileList.js';
import { useStore } from '../state/store.jsx';
import { APPLIANCES, APPLIANCE, MEAL_TYPES, TAGS } from '../data/meta.js';
import { ING } from '../data/ingredients.js';
import { costPerServing, effortIndex } from '../lib/recipeMath.js';
import { handleImageInput } from '../lib/images.js';


const SECTIONS = [['basics', 'Basics'], ['ingredients', 'Ingredients'], ['steps', 'Steps'], ['card', 'Card']];
function sectionForField(id) {
  if (id === 'f-ingredients' || id.startsWith('f-qty-')) return 'ingredients';
  if (id.startsWith('f-step-') || id === 'f-notes') return 'steps';
  return 'basics';
}

const ICONS_SHOWN = 14;
const COVERS = [
  'pot', 'noodles', 'rice', 'daal', 'curry', 'soup', 'salad', 'egg', 'sandwich', 'burger', 'pizza', 'pancakes', 'bread', 'cheese',
  'kheer', 'icecream', 'cupcake', 'donut', 'cookie', 'chocolate', 'smoothie', 'lassi', 'juice', 'tea', 'coffee', 'milk',
  'oats', 'cereal', 'chana', 'yogurt', 'potato', 'drumstick', 'chilli', 'tomato', 'banana', 'apple', 'lemon', 'peanutbutter',
  'honey', 'jam', 'biscuits', 'chips', 'greenpot', 'bluepot',
];
const COLOURS = ['#ffe9a8', '#ffe0d6', '#d8f0d0', '#cfe8f5', '#e6dcf5', '#f3dcc0', '#ffd6e4', '#fff3dc'];
const LIMITS = { title: [3, 60], desc: 160, prep: 180, cook: 240, servings: 12, step: 400 };

const blank = () => ({
  title: '', desc: '', meal: MEAL_TYPES.includes('Dinner') ? 'Dinner' : MEAL_TYPES[0] || '', prep: 5, cook: 10, servings: 1, appliances: ['kettle'], utensils: '',
  ingredients: [], steps: [{ text: '', tip: '', photo: null }], tags: [], notes: '',
  sprite: 'pot', colour: COLOURS[0], cover: null, skill: 1, cleanup: 1,
});

const isNum = (v, lo, hi) => v !== '' && Number.isFinite(+v) && +v >= lo && +v <= hi;
const str = (v, d = '') => (typeof v === 'string' ? v : d);

/** Restore a saved draft, keeping only fields that still make sense. */
function loadDraft(draftKey) {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (!d || typeof d !== 'object') return null;
    const b = blank();
    const steps = Array.isArray(d.steps) ? d.steps.filter((s) => s && typeof s === 'object')
      .map((s) => ({ text: str(s.text), tip: str(s.tip), photo: str(s.photo).startsWith('data:') ? s.photo : null })) : [];
    return {
      ...b,
      title: str(d.title), desc: str(d.desc), notes: str(d.notes), utensils: str(d.utensils),
      meal: MEAL_TYPES.includes(d.meal) ? d.meal : b.meal,
      prep: d.prep ?? b.prep, cook: d.cook ?? b.cook, servings: d.servings ?? b.servings,
      skill: [1, 2, 3].includes(d.skill) ? d.skill : 1, cleanup: [1, 2, 3].includes(d.cleanup) ? d.cleanup : 1,
      appliances: Array.isArray(d.appliances) ? d.appliances.filter((a) => APPLIANCE[a]) : b.appliances,
      tags: Array.isArray(d.tags) ? d.tags.filter((t) => TAGS.includes(t)) : [],
      ingredients: Array.isArray(d.ingredients) ? d.ingredients.filter((i) => i && ING[i.id])
        .map((i) => ({ id: i.id, qty: Number.isFinite(+i.qty) ? +i.qty : 0, note: str(i.note), optional: !!i.optional })) : [],
      steps: steps.length ? steps : b.steps,
      sprite: COVERS.includes(d.sprite) ? d.sprite : b.sprite,
      colour: COLOURS.includes(d.colour) ? d.colour : b.colour,
      cover: str(d.cover).startsWith('data:') ? d.cover : null,
    };
  } catch {
    return null;
  }
}

/** Form state from an existing recipe (edit mode). Photos already stored stay as their addresses. */
function fromRecipe(r) {
  const b = blank();
  return {
    ...b,
    title: r.title, desc: r.desc || '', notes: r.notes || '', utensils: (r.utensils || []).join(', '),
    meal: MEAL_TYPES.includes(r.meal) ? r.meal : '', prep: r.prep, cook: r.cook, servings: r.servings, skill: r.skill || 1, cleanup: r.cleanup || 1,
    appliances: r.appliances.filter((a) => APPLIANCE[a] && (a !== 'none' || r.appliances.length === 1)), tags: (r.tags || []).filter((tag) => TAGS.includes(tag)),
    ingredients: r.ingredients.map((i) => ({ id: i.id, qty: i.qty, note: i.note || '', optional: !!i.optional })),
    steps: r.steps.length ? r.steps.map((s) => ({ text: s.text, tip: s.tip || '', photo: s.photo || null })) : b.steps,
    sprite: r.sprite || b.sprite, colour: r.colour || b.colour, cover: r.cover || null,
  };
}

function isBlank(f) {
  const initial = blank();
  return !f.title.trim() && !f.desc.trim() && !f.ingredients.length && !f.cover && !f.notes.trim()
    && !f.utensils.trim() && !f.steps.some((s) => s.text.trim() || s.photo || s.tip.trim())
    && !f.tags.length && f.appliances.join() === initial.appliances.join()
    && ['meal', 'prep', 'cook', 'servings', 'skill', 'cleanup', 'sprite', 'colour'].every((k) => String(f[k]) === String(initial[k]));
}

/** Field-by-field problems. Keys match element ids so the summary can jump to them. */
function validate(f) {
  const e = {};
  const name = f.title.trim();
  if (!name) e.title = 'Give your recipe a name.';
  else if (name.length < LIMITS.title[0]) e.title = 'The name needs at least 3 letters.';
  else if (name.length > LIMITS.title[1]) e.title = 'Keep the name under 60 characters.';
  if (f.desc.length > LIMITS.desc) e.desc = `Keep the description under ${LIMITS.desc} characters.`;
  if (!isNum(f.prep, 0, LIMITS.prep)) e.prep = 'Use 0–180 min.';
  if (!isNum(f.cook, 0, LIMITS.cook)) e.cook = 'Use 0–240 min.';
  if (!isNum(f.servings, 1, LIMITS.servings) || !Number.isInteger(+f.servings)) e.servings = 'A whole number, 1–12.';
  if (!MEAL_TYPES.includes(f.meal)) e.meal = 'Pick a current meal type.';
  if (!f.appliances.length) e.appliances = 'Pick at least one (or "No appliance").';
  if (!f.ingredients.length) e.ingredients = 'Add at least one ingredient.';
  const badQty = f.ingredients.map((i, idx) => (i.qty > 0 ? -1 : idx)).filter((i) => i >= 0);
  if (badQty.length) e.qty = badQty;
  if (!f.steps.some((s) => s.text.trim())) e.steps = 'Write at least one step.';
  const emptyWithStuff = e.steps ? [] : f.steps.map((s, idx) => (!s.text.trim() && (s.tip.trim() || s.photo) ? idx : -1)).filter((i) => i >= 0);
  const tooLong = f.steps.map((s, idx) => (s.text.length > LIMITS.step ? idx : -1)).filter((i) => i >= 0);
  if (emptyWithStuff.length || tooLong.length) e.stepText = { empty: emptyWithStuff, long: tooLong };
  return e;
}

function summaryItems(e, f) {
  const items = [];
  if (e.title) items.push({ id: 'f-title', label: 'Name', msg: e.title });
  if (e.desc) items.push({ id: 'f-desc', label: 'Description', msg: e.desc });
  if (e.prep) items.push({ id: 'f-prep', label: 'Prep time', msg: e.prep });
  if (e.cook) items.push({ id: 'f-cook', label: 'Cook time', msg: e.cook });
  if (e.servings) items.push({ id: 'f-servings', label: 'Portions', msg: e.servings });
  if (e.meal) items.push({ id: 'f-meal', label: 'Meal', msg: e.meal });
  if (e.appliances) items.push({ id: 'f-appliances', label: 'Appliances', msg: e.appliances });
  if (e.ingredients) items.push({ id: 'f-ingredients', label: 'Ingredients', msg: e.ingredients });
  if (e.qty) items.push({ id: `f-qty-${e.qty[0]}`, label: 'Ingredients', msg: `${e.qty.map((i) => (ING[f.ingredients[i].id]?.name || 'An ingredient')).join(', ')} need${e.qty.length === 1 ? 's' : ''} an amount.` });
  if (e.steps) items.push({ id: 'f-step-0', label: 'Steps', msg: e.steps });
  if (e.stepText?.empty.length) items.push({ id: `f-step-${e.stepText.empty[0]}`, label: 'Steps', msg: `Step ${e.stepText.empty.map((i) => i + 1).join(', ')} has a tip or photo but no text.` });
  if (e.stepText?.long.length) items.push({ id: `f-step-${e.stepText.long[0]}`, label: 'Steps', msg: `Step ${e.stepText.long.map((i) => i + 1).join(', ')} is too long (max ${LIMITS.step}).` });
  return items;
}

function FieldError({ id, msg }) {
  if (!msg) return null;
  return <span className="field-error" id={id} role="status">{msg}</span>;
}

export default function AddRecipe() {
  const { me, isMod, allRecipes, submitRecipe, updateRecipe, notify, submitted } = useStore();
  const { id: editId } = useParams();
  const navigate = useNavigate();
  const editing = editId ? allRecipes.find((r) => r.id === editId) : null;
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState(null); // { msg, fields }
  const draftKey = me ? 'gikitchen:draft:' + me.id : null;
  const [restored] = useState(() => (editId || !draftKey ? null : loadDraft(draftKey)));
  const [f, setF] = useState(() => (editing ? fromRecipe(editing) : restored || blank()));
  const [showRestored, setShowRestored] = useState(!!restored && !isBlank(restored));
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState(false);
  const [photoErr, setPhotoErr] = useState({});
  const [draftNote, setDraftNote] = useState('');
  const [allIcons, setAllIcons] = useState(false);
  const [viewer, setViewer] = useState(null);
  const summaryRef = useRef(null);
  const mobile = usePhone();
  const [section, setSection] = useState('basics');
  const [showTools, setShowTools] = useState(false);
  const sectionIndex = SECTIONS.findIndex(([key]) => key === section);
  const choose = (key) => {
    setSection(key);
    window.scrollTo(0, 0);
  };

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (key, value) => setF((current) => {
    const selected = current[key];
    if (selected.includes(value)) return { ...current, [key]: selected.filter((id) => id !== value) };
    if (key === 'appliances') {
      const appliances = value === 'none' ? ['none'] : [...selected.filter((id) => id !== 'none'), value];
      return { ...current, appliances };
    }
    return { ...current, [key]: [...selected, value] };
  });
  const setIng = (idx, patch) => setF((p) => ({ ...p, ingredients: p.ingredients.map((x, i) => (i === idx ? { ...x, ...patch } : x)) }));
  const setStep = (idx, patch) => setF((p) => ({ ...p, steps: p.steps.map((x, i) => (i === idx ? { ...x, ...patch } : x)) }));
  const insertStep = (idx) => {
    if (processing || busy || f.steps.length >= 25) return;
    setServerError(null);
    setF((p) => ({ ...p, steps: [...p.steps.slice(0, idx), { text: '', tip: '', photo: null }, ...p.steps.slice(idx)] }));
    setPhotoErr((errors) => Object.fromEntries(Object.entries(errors).map(([key, value]) => {
      const n = /^step(\d+)$/.exec(key);
      return [n && Number(n[1]) >= idx ? 'step' + (Number(n[1]) + 1) : key, value];
    })));
    requestAnimationFrame(() => {
      const field = document.getElementById('f-step-' + idx);
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: 'center' });
    });
  };
  const removeStep = (idx) => {
    setF((p) => ({ ...p, steps: p.steps.filter((_, j) => j !== idx) }));
    setPhotoErr({});
  };

  // Errors appear after the first submit attempt, then update live as things get fixed.
  const errors = tried ? validate(f) : {};
  const items = summaryItems(errors, f);
  if (serverError) {
    const FIELD_IDS = { title: 'f-title', desc: 'f-desc', prep: 'f-prep', cook: 'f-cook', servings: 'f-servings', meal: 'f-meal', utensils: 'f-utensils', notes: 'f-notes', appliances: 'f-appliances', ingredients: 'f-ingredients', steps: 'f-step-0' };
    const entries = Object.entries(serverError.fields || {});
    if (entries.length) {
      for (const [k, msg] of entries) {
        const root = k.split('.')[0];
        const stepIdx = k.match(/^steps\.(\d+)/)?.[1];
        items.push({ id: stepIdx ? `f-step-${stepIdx}` : FIELD_IDS[root] || 'f-title', label: 'Server', msg });
      }
    } else items.push({ id: 'f-title', label: 'Couldn’t submit', msg: serverError.msg });
  }

  const pendingDraft = useRef(null);
  useEffect(() => {
    const flushDraft = () => pendingDraft.current?.();
    window.addEventListener('pagehide', flushDraft);
    return () => {
      window.removeEventListener('pagehide', flushDraft);
      flushDraft();
    };
  }, []);

  // Autosave a draft so a refresh or accidental tab close doesn't lose work.
  useEffect(() => {
    if (sent || editId || !draftKey) return undefined;
    const saveDraft = () => {
      pendingDraft.current = null;
      try {
        if (isBlank(f)) { localStorage.removeItem(draftKey); return; }
        localStorage.setItem(draftKey, JSON.stringify(f));
        setDraftNote('');
      } catch {
        try {
          localStorage.setItem(draftKey, JSON.stringify({ ...f, cover: null, steps: f.steps.map((s) => ({ ...s, photo: null })) }));
          setDraftNote("Draft saved without photos (they're too big for this device).");
        } catch {
          setDraftNote("Couldn't save a draft on this device.");
        }
      }
    };
    pendingDraft.current = saveDraft;
    const timer = setTimeout(() => pendingDraft.current?.(), 500);
    return () => clearTimeout(timer);
  }, [f, sent, editId, draftKey]);

  const preview = {
    ...f,
    prep: +f.prep || 0, cook: +f.cook || 0, servings: Math.max(1, Math.round(+f.servings) || 1),
    steps: f.steps.filter((s) => s.text.trim()),
    ingredients: f.ingredients.filter((i) => i.qty > 0),
  };
  const effort = effortIndex({ ...preview, steps: preview.steps.length ? preview.steps : [{}] });
  const cost = preview.ingredients.length ? costPerServing(preview) : 0;

  const jumpTo = (id) => {
    if (mobile) {
      setSection(sectionForField(id));
      if (id === 'f-appliances') setShowTools(true);
    }
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      const input = target?.querySelector('input, button') || target;
      input?.focus({ preventScroll: true });
      input?.scrollIntoView({ block: 'center' });
    });
  };

  const [processing, setProcessing] = useState(false);
  const photoInput = (key, onDone) => async (event) => {
    setProcessing(true);
    try {
      await handleImageInput(event,
        (src) => { onDone(src); setPhotoErr((p) => ({ ...p, [key]: '' })); },
        (msg) => setPhotoErr((p) => ({ ...p, [key]: msg })),
      );
    } finally {
      setProcessing(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy || processing || (mobile && section !== 'card')) return;
    setTried(true);
    setServerError(null);
    const errs = validate(f);
    if (Object.keys(errs).length) {
      if (!mobile) notify('A few things need fixing', 'warning', 'error');
      requestAnimationFrame(() => {
        summaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        summaryRef.current?.focus({ preventScroll: true });
      });
      return;
    }
    setBusy(true);
    const payload = {
        ...preview,
        utensils: f.utensils.split(',').map((u) => u.trim()).filter(Boolean),
        title: f.title.trim(), desc: f.desc.trim(), notes: f.notes.trim(),
        prep: Math.round(+f.prep), cook: Math.round(+f.cook), servings: +f.servings,
        cover: f.cover || null,
        ingredients: preview.ingredients.map((i) => ({ id: i.id, qty: +i.qty, note: i.note?.trim() || null, optional: !!i.optional })),
        steps: preview.steps.map((s) => ({ text: s.text.trim(), tip: s.tip.trim() || null, photo: s.photo || null })),
    };
    try {
      if (editing) {
        const saved = await updateRecipe(editing.id, payload);
        const backToReview = saved.status === 'pending' && editing.status !== 'pending';
        notify(backToReview ? 'Saved. A moderator will check the changes.' : 'Changes saved', 'sparkle');
        navigate(`/recipe/${editing.id}`);
        return;
      }
      await submitRecipe(payload);
      pendingDraft.current = null;
      try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
      setSent(true);
      window.scrollTo({ top: 0 });
      notify('Sent to moderators!', 'sparkle');
    } catch (err) {
      setServerError({ msg: err.message, fields: err.fields });
      notify(err.status ? 'The server found a problem with the recipe' : err.message, 'warning', 'error');
      requestAnimationFrame(() => summaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } finally {
      setBusy(false);
    }
  };

  const startOver = () => {
    pendingDraft.current = null;
    setServerError(null);
    setF(blank()); setTried(false); setPhotoErr({}); setShowRestored(false);
    setSection('basics'); setShowTools(false); setAllIcons(false); setDraftNote('');
    try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
  };

  if (!me) {
    return (
      <>
        {!mobile && <div className="page-head"><Sprite name="sparkle" size={44} /><h1>Share a recipe</h1></div>}
        <LoginPrompt sprite="sparkle" title="Log in to share a recipe">A moderator checks your recipe before it goes live.</LoginPrompt>
      </>
    );
  }

  if (editId && !editing) {
    return (
      <div className="empty pixel">
        <Sprite name="pot" size={72} />
        <h2>Recipe not found</h2>
        <p className="muted">It may have been deleted.</p>
        <Link className="btn" to="/me?tab=mine">My recipes</Link>
      </div>
    );
  }
  if (editing && editing.author !== me.id && !isMod) {
    return (
      <div className="empty pixel">
        <Sprite name="chefhat" size={72} />
        <h2>Not your recipe</h2>
        <p className="muted">Only the author or a moderator can edit it.</p>
        <Link className="btn" to={`/recipe/${editing.id}`}>Back to the recipe</Link>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="empty pixel" style={{ maxWidth: 620, margin: '20px auto' }}>
        <Sprite name="check" size={90} className="float" />
        <h1>Submitted!</h1>
        <p className="muted">A moderator will check it soon.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Link to="/me?tab=mine" className="btn">View my recipes ({submitted.length})</Link>
          <button className="btn white" onClick={() => { startOver(); setSent(false); }}>Add another</button>
        </div>
      </div>
    );
  }

  const inv = (bad) => (bad ? 'invalid' : undefined);
  const stepBad = (idx) => (errors.steps && idx === 0) || errors.stepText?.empty.includes(idx) || errors.stepText?.long.includes(idx);
  const icons = allIcons ? COVERS : COVERS.slice(0, ICONS_SHOWN).concat(COVERS.indexOf(f.sprite) >= ICONS_SHOWN ? [f.sprite] : []);

  const footer = (
    <div className="share-footer">
      {editing && <Link to={`/recipe/${editing.id}`} className="btn white" style={{ width: 'calc(100% - 6px)', marginTop: 10 }}>Cancel</Link>}
      {editing ? null : draftNote ? <p className="small draft-note warn">{draftNote}</p> : !isBlank(f) && <p className="small muted draft-note">Draft saved on this device</p>}
    </div>
  );

  return (
    <div className="share-page">
      <div className="page-head"><Sprite name={editing ? 'write' : 'sparkle'} size={44} /><h1>{editing ? 'Edit recipe' : 'Share a recipe'}</h1></div>
      {mobile && <PhoneSections label="Recipe sections" sections={SECTIONS} current={section} onSelect={choose} />}
      {editing && editing.author === me.id && !isMod && editing.status === 'approved' && (
        <div className="draft-bar" role="note"><Sprite name="clipboard" size={22} /> <span className="grow">Saving changes hides the recipe until a moderator checks it again.</span></div>
      )}
      {editing?.status === 'rejected' && editing.reason && (
        <div className="draft-bar" role="note"><Sprite name="warning" size={22} /> <span className="grow"><b>Moderator:</b> {editing.reason}</span></div>
      )}

      {showRestored && (!mobile || section === 'basics') && (
        <div className="draft-bar" role="status">
          <Sprite name="book" size={22} /> <span className="grow">{mobile ? 'Draft restored' : 'We kept your unfinished recipe.'}</span>
          <button type="button" className="btn sm white" disabled={processing || busy} onClick={startOver}>Start over</button>
          <button type="button" className="btn sm white" onClick={() => setShowRestored(false)} aria-label="Dismiss">✕</button>
        </div>
      )}

      {items.length > 0 && (
        <div className="error-summary pixel" role="alert" tabIndex={-1} ref={summaryRef}>
          <div className="row" style={{ gap: 10 }}>
            <Sprite name="warning" size={30} />
            <div>
              <b className="px">{items.length === 1 ? 'Check this field' : `Check these ${items.length} fields`}</b>
            </div>
          </div>
          <ul>
            {items.map((it) => (
              <li key={it.id + it.msg}>
                <button type="button" className="error-link" onClick={() => jumpTo(it.id)}><b>{it.label}:</b> {it.msg}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form className="two-col" onSubmit={submit} noValidate>
        <div className="stack" hidden={mobile && section === 'card'}>
          <section className="pixel panel recipe-basics" hidden={mobile && section !== 'basics'}>
            {!mobile && <h2>Basics</h2>}
            <label className="field">
              <span className="field-head">Recipe name * <small className={`count ${f.title.length > 50 ? 'warn' : ''}`}>{f.title.length}/60</small></span>
              <input id="f-title" type="text" value={f.title} maxLength={60} className={inv(errors.title)} aria-invalid={!!errors.title}
                aria-describedby={errors.title ? 'e-title' : undefined} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Kettle Masala Oats" />
              <FieldError id="e-title" msg={errors.title} />
            </label>
            <label className="field">
              <span className="field-head">Short description <small className={`count ${f.desc.length > LIMITS.desc ? 'over' : ''}`}>{f.desc.length}/{LIMITS.desc}</small></span>
              <textarea id="f-desc" value={f.desc} className={inv(errors.desc)} aria-invalid={!!errors.desc} onChange={(e) => set('desc', e.target.value)} placeholder="One line about it" />
              <FieldError id="e-desc" msg={errors.desc} />
            </label>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 12 }}>
              <label className="field"><span>Meal</span><select id="f-meal" value={f.meal} onChange={(e) => set('meal', e.target.value)}>
                {!f.meal && <option value="" disabled>Choose a meal</option>}
                {MEAL_TYPES.map((m) => <option key={m}>{m}</option>)}
              </select><FieldError id="e-meal" msg={errors.meal} /></label>
              {[['prep', 'Prep (min)', 0, 180], ['cook', 'Cook (min)', 0, 240], ['servings', 'Portions', 1, 12]].map(([k, label, lo, hi]) => (
                <label className="field" key={k}><span>{label}</span>
                  <input id={`f-${k}`} type="number" inputMode="numeric" min={lo} max={hi} value={f[k]} className={inv(errors[k])} aria-invalid={!!errors[k]}
                    aria-describedby={errors[k] ? `e-${k}` : undefined} onChange={(e) => set(k, e.target.value)} />
                  <FieldError id={`e-${k}`} msg={errors[k]} />
                </label>
              ))}
            </div>
            <div className="grid skill-fields">
              <label className="field"><span>{mobile ? 'Skill' : 'Skill needed'}</span>
                <select value={f.skill} onChange={(e) => set('skill', +e.target.value)}><option value={1}>Beginner</option><option value={2}>Some practice</option><option value={3}>Confident cook</option></select>
              </label>
              <label className="field"><span>Cleanup</span>
                <select value={f.cleanup} onChange={(e) => set('cleanup', +e.target.value)}><option value={1}>One mug or bowl</option><option value={2}>A few things</option><option value={3}>Big cleanup</option></select>
              </label>
            </div>
          </section>

          <section hidden={mobile && section !== 'basics'} className={`pixel panel ${errors.appliances ? 'has-error' : ''}`}>
            {mobile ? (
              <ApplianceSummary controls="f-appliances" selected={APPLIANCES.filter((a) => f.appliances.includes(a.id))}
                expanded={showTools} onToggle={() => setShowTools(!showTools)} />
            ) : <h2>Appliances</h2>}
            <div className="appliance-grid" id="f-appliances" tabIndex={-1} hidden={mobile && !showTools}>
              {APPLIANCES.map((a) => (
                <button type="button" key={a.id} className={`appliance ${f.appliances.includes(a.id) ? 'on' : ''}`} aria-pressed={f.appliances.includes(a.id)} onClick={() => toggle('appliances', a.id)}>
                  <Sprite name={a.sprite} size={38} />{a.name}
                </button>
              ))}
            </div>
            <FieldError id="e-appliances" msg={errors.appliances} />
            <label className="field" style={{ marginTop: 14 }}><span>Utensils</span><input id="f-utensils" type="text" value={f.utensils} onChange={(e) => set('utensils', e.target.value)} placeholder="Mug, spoon, plate" /></label>
          </section>

          <section hidden={mobile && section !== 'ingredients'} className={`pixel panel ${errors.ingredients || errors.qty ? 'has-error' : ''}`}>
            <h2>Ingredients</h2>
            <div id="f-ingredients" tabIndex={-1}>
              <IngredientPicker exclude={f.ingredients.map((i) => i.id)} placeholder="Search ingredients…" onPick={(i) => set('ingredients', [...f.ingredients, { id: i.id, qty: i.unit === 'g' || i.unit === 'ml' ? 100 : 1, note: '', optional: false }])} />
            </div>
            <FieldError id="e-ingredients" msg={errors.ingredients} />
            {!mobile && f.ingredients.length === 0 && !errors.ingredients && <p className="small muted" style={{ marginBottom: 0 }}>Nothing added yet.</p>}
            <ul className="ing-list" style={{ marginTop: 10 }}>
              {f.ingredients.map((i, idx) => {
                const ing = ING[i.id];
                const bad = errors.qty?.includes(idx);
                return (
                  <li key={i.id} style={{ flexWrap: 'wrap' }} className={bad ? 'row-error' : undefined}>
                    <Sprite name={ing.sprite} size={30} />
                    <b className="ingredient-name">{ing.name}</b>
                    <div className="amount">
                      <input id={`f-qty-${idx}`} type="number" min={0} inputMode="decimal" step="0.25" value={i.qty || ''} placeholder="0" className={inv(bad)} aria-invalid={!!bad}
                        onChange={(e) => setIng(idx, { qty: e.target.value === '' ? 0 : Math.max(0, +e.target.value) })} style={{ width: 84, padding: '6px 8px' }} aria-label={`${ing.name} quantity`} />
                      <span className="small">{ing.unit === 'pc' ? 'pcs' : ing.unit}</span>
                    </div>
                    <input type="text" value={i.note} onChange={(e) => setIng(idx, { note: e.target.value })} placeholder="note, e.g. chopped" className="ingredient-note" aria-label={`${ing.name} note`} />
                    <label className="small row" style={{ gap: 4 }}><input type="checkbox" checked={i.optional} onChange={(e) => setIng(idx, { optional: e.target.checked })} /> optional</label>
                    <button type="button" className="btn sm white" onClick={() => set('ingredients', f.ingredients.filter((_, j) => j !== idx))} aria-label={`Remove ${ing.name}`}>✕</button>
                    {bad && <FieldError msg="Needs an amount above 0." />}
                  </li>
                );
              })}
            </ul>
          </section>

          <section hidden={mobile && section !== 'steps'} className={`pixel panel ${errors.steps || errors.stepText ? 'has-error' : ''}`}>
            <h2>Steps</h2>
            {f.steps.map((s, idx) => {
              const bad = stepBad(idx);
              const msg = (errors.steps && idx === 0 && errors.steps)
                || (errors.stepText?.empty.includes(idx) && 'Add some text for this step.')
                || (errors.stepText?.long.includes(idx) && `Too long (${s.text.length}/${LIMITS.step}).`);
              return (
                <Fragment key={idx}>
                {idx > 0 && f.steps.length < 25 && <div className="step-insert">
                  <button type="button" disabled={processing || busy} onClick={() => insertStep(idx)}
                    aria-label={`Insert a step between steps ${idx} and ${idx + 1}`}>+ Insert step</button>
                </div>}
                <div className="step-edit">
                  <span className="num">{idx + 1}</span>
                  <div>
                    <textarea id={`f-step-${idx}`} value={s.text} className={inv(bad)} aria-invalid={!!bad} onChange={(e) => setStep(idx, { text: e.target.value })}
                      placeholder={idx === 0 ? 'e.g. Boil water in the kettle…' : 'Next step…'} aria-label={`Step ${idx + 1}`} style={{ minHeight: 60 }} />
                    <FieldError msg={msg} />
                    <input type="text" value={s.tip} onChange={(e) => setStep(idx, { tip: e.target.value })} placeholder="Tip (optional)" style={{ marginTop: 6, padding: '6px 10px' }} aria-label={`Tip for step ${idx + 1}`} />
                    <div className="row" style={{ marginTop: 6 }}>
                      <label className="upload"><Sprite name="camera" size={16} /> {s.photo ? 'Change photo' : 'Add photo'}
                        <input type="file" disabled={processing || busy} accept="image/*" onChange={photoInput(`step${idx}`, (photo) => setStep(idx, { photo }))} />
                      </label>
                      {s.photo && (
                        <>
                          <button type="button" className="thumb-btn" onClick={() => setViewer({ images: [{ src: s.photo, title: `Step ${idx + 1}`, caption: s.text }], index: 0 })} aria-label={`View photo for step ${idx + 1}`}>
                            <img src={s.photo} alt="" className="thumb" />
                          </button>
                          <button type="button" className="btn sm white" onClick={() => setStep(idx, { photo: null })}>Remove</button>
                        </>
                      )}
                    </div>
                    <FieldError msg={photoErr[`step${idx}`]} />
                  </div>
                  <button type="button" className="btn sm white" disabled={busy || processing || f.steps.length === 1} onClick={() => removeStep(idx)} aria-label={`Remove step ${idx + 1}`}>✕</button>
                </div>
                </Fragment>
              );
            })}
            {f.steps.length < 25
              ? <button type="button" className="btn white" disabled={processing || busy} onClick={() => insertStep(f.steps.length)}>+ Add step</button>
              : <p className="small muted">25 steps reached. Remove a step to add another.</p>}
          </section>

          <section className="pixel panel" hidden={mobile && section !== 'steps'}>
            <h2>Tags & notes</h2>
            <div className="chips">
              {TAGS.map((t) => <button type="button" key={t} className={`chip ${f.tags.includes(t) ? 'on' : ''}`} aria-pressed={f.tags.includes(t)} onClick={() => toggle('tags', t)}>#{t}</button>)}
            </div>
            <label className="field" style={{ marginTop: 14 }}><span>Notes</span><textarea id="f-notes" value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Swaps, variations…" /></label>
          </section>
          {mobile && section !== 'card' && (
            <div className="share-next">
              {sectionIndex > 0 && <button type="button" className="btn white" onClick={() => choose(SECTIONS[sectionIndex - 1][0])}>Back</button>}
              <button type="button" className="btn red" onClick={() => choose(SECTIONS[sectionIndex + 1][0])}>
                Next · {SECTIONS[sectionIndex + 1][1]} →
              </button>
            </div>
          )}
        </div>

        <aside className="stack add-aside" hidden={mobile && section !== 'card'}>
          <section className="pixel panel">
            <h2>{mobile ? 'Recipe card' : 'Card'}</h2>
            <div className="add-preview-art" style={{ backgroundColor: f.colour }}>
              {f.cover
                ? <button type="button" className="cover-view" onClick={() => setViewer({ images: [{ src: f.cover, title: f.title || 'Cover photo' }], index: 0 })} aria-label="View cover photo"><img src={f.cover} alt="" className="cover-img" /></button>
                : <Sprite name={f.sprite} size={84} />}
            </div>
            <h3 style={{ marginTop: 10 }}>{f.title.trim() || 'Your recipe name'}</h3>
            <div className="card-meta">
              <span><Sprite name="clock" size={16} /> {preview.prep + preview.cook} min</span>
              <span><Sprite name="coin" size={16} /> Rs {cost}/serving</span>
            </div>
            <div className="row" style={{ marginTop: 6 }}><EffortFlames score={effort.score} size={16} /> <span className="small">{effort.label}</span></div>

            <p className="small px" style={{ marginTop: 14 }}>Photo</p>
            <div className="row" style={{ gap: 8 }}>
              <label className="upload"><Sprite name="camera" size={16} /> {f.cover ? 'Change photo' : 'Use my photo'}
                <input type="file" disabled={processing || busy} accept="image/*" onChange={photoInput('cover', (cover) => set('cover', cover))} />
              </label>
              {f.cover && <button type="button" className="btn sm white" onClick={() => set('cover', null)}>Use an icon instead</button>}
            </div>
            <FieldError msg={photoErr.cover} />

            {!f.cover && (
              <>
                <p className="small px" style={{ marginTop: 14 }}>Or pick an icon</p>
                <div className="icon-grid">
                  {icons.map((c) => (
                    <button type="button" key={c} className={`icon-btn ${f.sprite === c ? 'on' : ''}`} onClick={() => set('sprite', c)} aria-label={`Icon: ${c}`} aria-pressed={f.sprite === c} title={c}>
                      <Sprite name={c} size={26} />
                    </button>
                  ))}
                  <button type="button" className="icon-btn more" onClick={() => setAllIcons((v) => !v)} aria-expanded={allIcons}>
                    {allIcons ? 'Less' : `+${COVERS.length - ICONS_SHOWN}`}
                  </button>
                </div>
              </>
            )}
            <p className="small px" style={{ marginTop: 12 }}>Background</p>
            <div className="chips">
              {COLOURS.map((c) => <button type="button" key={c} className={`chip swatch-chip ${f.colour === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set('colour', c)} aria-label={`Colour ${c}`} aria-pressed={f.colour === c} />)}
            </div>
          </section>
          <button type="submit" className="btn red" style={{ width: 'calc(100% - 6px)' }} disabled={busy || processing}>{processing ? 'Preparing photo…' : busy ? (editing ? 'Saving…' : 'Sending…') : editing ? (editing.author === me.id && !isMod ? 'Save and send for review' : 'Save changes') : 'Submit for review'}</button>
          {mobile && <button type="button" className="btn white" onClick={() => choose('steps')}>Back to steps</button>}
          {!mobile && footer}
        </aside>
        {mobile && footer}
      </form>

      {viewer && <Lightbox images={viewer.images} index={viewer.index} onIndex={(index) => setViewer((v) => ({ ...v, index }))} onClose={() => setViewer(null)} />}
    </div>
  );
}
