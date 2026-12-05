import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, EffortFlames, Modal, PieChart, Stars } from '../components/ui.jsx';
import ShareCard from '../components/ShareCard.jsx';
import { useStore } from '../state/store.jsx';
import { ING, SHOP } from '../data/ingredients.js';
import { APPLIANCE, USERS } from '../data/meta.js';
import { avgRating, costPerServing, daysAgo, effortIndex, formatQty, nutritionPerServing } from '../lib/recipeMath.js';

function readImage(file, cb) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => cb(r.result);
  r.readAsDataURL(file);
}

function FragmentRow({ p }) {
  return (
    <>
      <span className="px">{p.label}</span>
      <span className="meter" title={p.note}><i style={{ width: `${p.value * 20}%` }} /></span>
      <span className="small muted">{p.note}</span>
    </>
  );
}

function ReviewForm({ recipeId }) {
  const { addReview, notify } = useStore();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const [madeIt, setMadeIt] = useState(true);
  const [photo, setPhoto] = useState(null);
  const submit = (e) => {
    e.preventDefault();
    if (!stars) return notify('Pick a star rating first', 'star');
    addReview({ recipe: recipeId, stars, text, madeIt, photo });
    setStars(0); setText(''); setPhoto(null);
    notify(madeIt ? 'Nice cooking! Review posted' : 'Review posted', 'heart');
  };
  return (
    <form onSubmit={submit} className="pixel panel" style={{ background: 'var(--cream)', marginBottom: 16 }}>
      <div className="row" style={{ marginBottom: 10 }}>
        <Stars value={stars} onChange={setStars} size={30} />
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={madeIt} onChange={(e) => setMadeIt(e.target.checked)} /> I made this!</label>
      </div>
      <textarea placeholder="How did it go?" value={text} onChange={(e) => setText(e.target.value)} aria-label="Review" />
      <div className="row between" style={{ marginTop: 10 }}>
        <label className="upload">
          <Sprite name="camera" size={18} /> {photo ? 'Change photo' : 'Add a photo'}
          <input type="file" accept="image/*" onChange={(e) => readImage(e.target.files?.[0], setPhoto)} />
        </label>
        {photo && <img src={photo} alt="Your upload preview" className="thumb" />}
        <button className="btn red">Post review</button>
      </div>
    </form>
  );
}

function Questions({ recipeId }) {
  const { questions, addQuestion, addAnswer, notify } = useStore();
  const list = questions.filter((q) => q.recipe === recipeId);
  const [text, setText] = useState('');
  const [reply, setReply] = useState({});
  return (
    <>
      <form className="row" style={{ marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; addQuestion(recipeId, text.trim()); setText(''); notify('Question posted', 'sparkle'); }}>
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask a question…" aria-label="Your question" style={{ flex: 1, minWidth: 200 }} />
        <button className="btn blue">Ask</button>
      </form>
      {list.length === 0 && <p className="muted small">No questions yet.</p>}
      {list.map((q) => (
        <div key={q.id} className="review">
          <Avatar userId={q.user} />
          <div>
            <div className="row" style={{ gap: 8 }}><b className="px">@{(USERS[q.user] || USERS.me).handle}</b><span className="small muted">{daysAgo(q.date)}</span></div>
            <p style={{ margin: '2px 0' }}><b>Q:</b> {q.text}</p>
            {q.answers.map((a, i) => (
              <div key={i} className="answer"><b className="px">@{(USERS[a.user] || USERS.me).handle}:</b> {a.text}</div>
            ))}
            <form className="row" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); const t = (reply[q.id] || '').trim(); if (!t) return; addAnswer(q.id, t); setReply({ ...reply, [q.id]: '' }); }}>
              <input type="text" value={reply[q.id] || ''} onChange={(e) => setReply({ ...reply, [q.id]: e.target.value })} placeholder="Reply…" aria-label="Answer" style={{ flex: 1, minWidth: 160, padding: '6px 10px' }} />
              <button className="btn sm white">Reply</button>
            </form>
          </div>
        </div>
      ))}
    </>
  );
}

function RecipeView() {
  const { id } = useParams();
  const { recipes, reviews, pantrySet, favourites, toggleFav, notes, setNote, notify, report } = useStore();
  const recipe = recipes.find((r) => r.id === id);
  const [servings, setServings] = useState(recipe?.servings || 1);
  const [done, setDone] = useState([]);
  const [tab, setTab] = useState('reviews');
  const [sharing, setSharing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportText, setReportText] = useState('');

  if (!recipe) {
    return (
      <div className="empty pixel">
        <Sprite name="pot" size={80} />
        <h2>Recipe not found</h2>
        <Link to="/explore" className="btn">Explore recipes</Link>
      </div>
    );
  }

  const scale = servings / recipe.servings;
  const effort = effortIndex(recipe);
  const nutrition = nutritionPerServing(recipe);
  const rs = reviews.filter((r) => r.recipe === recipe.id);
  const author = USERS[recipe.author] || USERS.me;
  const fav = favourites.includes(recipe.id);
  const missing = recipe.ingredients.filter((i) => !i.optional && !ING[i.id]?.always && !pantrySet.has(i.id));
  const pie = [
    { label: 'Protein', value: nutrition.protein * 4, grams: nutrition.protein, colour: '#e8574d' },
    { label: 'Carbs', value: nutrition.carbs * 4, grams: nutrition.carbs, colour: '#ffd35c' },
    { label: 'Fat', value: nutrition.fat * 9, grams: nutrition.fat, colour: '#7cb6e0' },
  ];

  return (
    <>
      <p className="small"><Link to="/explore">← All recipes</Link></p>
      <section className="recipe-hero pixel">
        <div className="art" style={{ background: recipe.colour }}>
          <Sprite name={recipe.sprite} size={180} title={recipe.title} className="float" />
          <span className="tag butter" style={{ position: 'absolute', top: 10, left: 10 }}>{recipe.meal}</span>
        </div>
        <div>
          <div className="chips" style={{ marginBottom: 8 }}>
            {recipe.tags.slice(0, 4).map((t) => <Link key={t} to={`/explore?tag=${t}`} className="tag mint" style={{ textDecoration: 'none' }}>#{t}</Link>)}
          </div>
          <h1 style={{ marginBottom: 8 }}>{recipe.title}</h1>
          <p style={{ fontSize: '1.08rem' }}>{recipe.desc}</p>
          <div className="row small">
            <Avatar userId={recipe.author} size={30} /> <span>by <b className="px">@{author.handle}</b></span>
            {rs.length > 0 && <span className="row" style={{ gap: 4 }}><Stars value={avgRating(rs)} size={16} /> ({rs.length})</span>}
          </div>
          <div className="stats">
            <div className="stat"><Sprite name="clock" size={22} /><b>{recipe.prep}m</b><small>Prep</small></div>
            <div className="stat"><Sprite name="flame" size={22} /><b>{recipe.cook}m</b><small>Cook</small></div>
            <div className="stat"><Sprite name="coin" size={22} /><b>Rs {costPerServing(recipe)}</b><small>Per serving</small></div>
            <div className="stat"><EffortFlames score={effort.score} size={14} /><b>{effort.score}/5</b><small>{effort.label}</small></div>
          </div>
          <div className="row">
            <button className={`btn ${fav ? 'red' : 'white'}`} onClick={() => { toggleFav(recipe.id); notify(fav ? 'Removed from favourites' : 'Saved to favourites', 'heart'); }}>
              <Sprite name="heart" size={20} /> {fav ? 'Saved' : 'Save'}
            </button>
            <button className="btn" onClick={() => setSharing(true)}><Sprite name="camera" size={20} /> Share card</button>

          </div>
        </div>
      </section>

      <div className="two-col" style={{ marginTop: 26 }}>
        <div className="stack">
          <section className="pixel panel">
            <div className="row between">
              <h2 style={{ margin: 0 }}><Sprite name="hand" size={26} /> Ingredients</h2>
              <div className="scaler" aria-label="Servings">
                <span className="small">Servings</span>
                <button className="btn sm white" onClick={() => setServings((s) => Math.max(1, s - 1))} aria-label="Fewer servings">−</button>
                <b>{servings}</b>
                <button className="btn sm white" onClick={() => setServings((s) => Math.min(12, s + 1))} aria-label="More servings">+</button>
              </div>
            </div>
            <ul className="ing-list" style={{ marginTop: 10 }}>
              {recipe.ingredients.map((i) => {
                const ing = ING[i.id];
                if (!ing) return null;
                const have = ing.always || pantrySet.has(i.id);
                return (
                  <li key={i.id} className={!have && !i.optional ? 'missing' : ''}>
                    <Sprite name={ing.sprite} size={30} title={ing.name} />
                    <span className="qty">{formatQty(i.qty * scale, ing.unit)}</span>
                    <span className="name">{ing.name}{i.note && <span className="muted small">, {i.note}</span>}{i.optional && <span className="tag peach" style={{ marginLeft: 6 }}>optional</span>}</span>
                    <span className="have small">{have ? <span className="stock-in">✓ have</span> : <span className="stock-out">need</span>}</span>
                  </li>
                );
              })}
            </ul>
            <div className="row" style={{ marginTop: 14 }}>
              <span className="small px">Appliances:</span>
              {recipe.appliances.map((a) => <span key={a} className="chip static"><Sprite name={APPLIANCE[a].sprite} size={20} /> {APPLIANCE[a].name}</span>)}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <span className="small px">Utensils:</span>
              {recipe.utensils.map((u) => <span key={u} className="tag lilac">{u}</span>)}
            </div>
            {recipe.appliances.some((a) => APPLIANCE[a].rulesNote) && (
              <div className="notice" style={{ marginTop: 12 }}>Check your hostel allows this appliance.</div>
            )}
          </section>

          <section className="pixel panel">
            <h2><Sprite name="pot" size={26} /> Steps</h2>
            <ol className="steps">
              {recipe.steps.map((s, idx) => (
                <li key={idx} className={done.includes(idx) ? 'done' : ''} title="Click to mark done" onClick={() => setDone((d) => (d.includes(idx) ? d.filter((x) => x !== idx) : [...d, idx]))}>
                  <div>
                    <p style={{ margin: 0 }}>{s.text}</p>
                    {s.tip && <div className="tip"><Sprite name="sparkle" size={18} /> <span>{s.tip}</span></div>}
                  </div>
                  <div className="step-pic">
                    {s.photo ? <img src={s.photo} alt={`Step ${idx + 1}`} /> : <Sprite name={s.sprite || recipe.sprite} size={50} />}
                  </div>
                </li>
              ))}
            </ol>
            {done.length === recipe.steps.length && (
              <div className="banner" style={{ marginTop: 14, border: '3px solid var(--ink)' }}>
                <Sprite name="chefhat" size={48} />
                <div className="grow"><b className="px" style={{ fontSize: '1.2rem' }}>Done! Enjoy.</b></div>
                <button className="btn red" onClick={() => setSharing(true)}>Share it!</button>
              </div>
            )}
          </section>

          {recipe.notes && (
            <section className="pixel panel" style={{ background: 'var(--sky)' }}>
              <h3>Notes from @{author.handle}</h3>
              <p style={{ margin: 0 }}>{recipe.notes}</p>
            </section>
          )}

          <details className="pixel panel" style={{ background: 'var(--cream)' }} open={!!notes[recipe.id]}>
            <summary className="px" style={{ cursor: 'pointer', fontSize: '1.1rem' }}>My notes <span className="small muted">(only you)</span></summary>
            <textarea style={{ marginTop: 10 }} value={notes[recipe.id] || ''} onChange={(e) => setNote(recipe.id, e.target.value)} placeholder="e.g. less water next time" aria-label="My notes" />
          </details>

          <section className="pixel panel">
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === 'reviews'} className={tab === 'reviews' ? 'on' : ''} onClick={() => setTab('reviews')}>Reviews ({rs.length})</button>
              <button role="tab" aria-selected={tab === 'qa'} className={tab === 'qa' ? 'on' : ''} onClick={() => setTab('qa')}>Questions</button>
            </div>
            {tab === 'reviews' ? (
              <>
                <ReviewForm recipeId={recipe.id} />
                {rs.length === 0 && <p className="muted small">No reviews yet.</p>}
                {rs.map((r) => (
                  <div key={r.id} className="review">
                    <Avatar userId={r.user} />
                    <div>
                      <div className="row" style={{ gap: 8 }}>
                        <b className="px">@{(USERS[r.user] || USERS.me).handle}</b>
                        <Stars value={r.stars} size={14} />
                        {r.madeIt && <span className="tag butter">made it</span>}
                        <span className="small muted">{daysAgo(r.date)}</span>
                      </div>
                      {r.text && <p style={{ margin: '4px 0 0' }}>{r.text}</p>}
                      {r.photo && (
                        <div className="review-photo" style={{ background: recipe.colour }}>
                          {r.photo.startsWith('data:') ? <img src={r.photo} alt="Review photo" /> : <Sprite name={r.photo} size={60} />}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </>
            ) : <Questions recipeId={recipe.id} />}
          </section>
        </div>

        <aside className="stack">
          <section className="pixel panel">
            <h2>Effort</h2>
            <div className="row" style={{ marginBottom: 12 }}><EffortFlames score={effort.score} size={24} /> <b className="px">{effort.label}</b></div>
            <div className="effort-mini">
              {effort.parts.map((p) => (
                <FragmentRow key={p.key} p={p} />
              ))}
            </div>
          </section>

          <section className="pixel panel">
            <h2>Nutrition <span className="small muted" style={{ fontFamily: 'var(--font-body)' }}>per serving</span></h2>
            <div className="pie-wrap">
              <PieChart data={pie} />
              <div>
                <b className="px" style={{ fontSize: '1.6rem' }}>{nutrition.kcal}</b> <span className="small">kcal</span>
                <ul className="legend" style={{ marginTop: 6 }}>
                  {pie.map((p) => <li key={p.label}><i style={{ background: p.colour }} /> {p.label} <b>{p.grams}g</b></li>)}
                </ul>
              </div>
            </div>
            <p className="disclaimer">Rough estimate, not dietary advice.</p>
          </section>

          <section className="pixel panel">
            <h2>Where to buy</h2>
            {missing.length === 0 ? <p className="small muted">You have everything.</p> : (
              <ul className="ing-list">
                {missing.map((i) => {
                  const ing = ING[i.id];
                  const best = [...ing.at].sort((a, b) => (b.inStock - a.inStock) || a.price - b.price)[0];
                  return (
                    <li key={i.id}>
                      <Sprite name={ing.sprite} size={26} />
                      <div>
                        <b>{ing.name}</b>
                        <div className="small muted">
                          {best ? <>{SHOP[best.shop].name} · Rs {best.price}{!best.inStock && <span className="stock-out"> · out</span>}</> : 'Unknown'}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <button className="text-btn" onClick={() => setReporting(true)}>Report a problem with this recipe</button>
        </aside>
      </div>

      {sharing && <ShareCard recipe={recipe} onClose={() => setSharing(false)} />}
      {reporting && (
        <Modal label="Report an error" onClose={() => setReporting(false)}>
          <h2>Report a problem</h2>
          <textarea value={reportText} onChange={(e) => setReportText(e.target.value)} placeholder="What's wrong?" aria-label="Report details" />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn red" onClick={() => { if (!reportText.trim()) return; report({ kind: 'recipe', target: recipe.id, text: reportText }); setReportText(''); setReporting(false); notify('Thanks! Sent to moderators', 'sparkle'); }}>Send report</button>
          </div>
        </Modal>
      )}
    </>
  );
}

// Re-mount per recipe so servings / ticked steps reset when you open another recipe.
export default function RecipePage() {
  const { id } = useParams();
  return <RecipeView key={id} />;
}
