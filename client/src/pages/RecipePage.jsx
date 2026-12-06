import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, BackButton, ConfirmDialog, UserLink, EffortFlames, EffortPill, Lightbox, Modal, PieChart, RatingPill, RecipeArt, Stars } from '../components/ui.jsx';
import ShareCard from '../components/ShareCard.jsx';
import { useStore } from '../state/store.jsx';
import { ING, SHOP } from '../data/ingredients.js';
import { APPLIANCE } from '../data/meta.js';
import { isPhoto } from '../lib/api.js';
import { handleImageInput } from '../lib/images.js';
import { avgRating, costPerServing, daysAgo, effortIndex, formatQty, nutritionPerServing, unknownInfo } from '../lib/recipeMath.js';

/** A small "Remove" link that asks first. Shown to the person who posted something, and to moderators. */
function RemoveLink({ what, onRemove }) {
  const { notify } = useStore();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className="text-btn danger-link" onClick={() => setAsking(true)}>Remove</button>
      {asking && (
        <ConfirmDialog title={`Remove this ${what}?`} confirmLabel="Remove" busy={busy} onCancel={() => !busy && setAsking(false)}
          onConfirm={async () => {
            setBusy(true);
            try { await onRemove(); notify(`Removed the ${what}`, 'trash'); setAsking(false); } catch (err) { notify(err.message, 'tomato', 'error'); setBusy(false); }
          }}>
          <p>It can't be brought back.</p>
        </ConfirmDialog>
      )}
    </>
  );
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

function InlineLogin({ children }) {
  const next = encodeURIComponent(window.location.hash.replace(/^#/, '') || '/');
  return (
    <div className="inline-login">
      <Sprite name="chefhat" size={26} />
      <span className="grow">{children}</span>
      <Link className="btn sm" to={`/login?next=${next}`}>Log in</Link>
    </div>
  );
}

function ReviewForm({ recipe, mine }) {
  const { me, addReview, notify } = useStore();
  const [editing, setEditing] = useState(false);
  const [stars, setStars] = useState(mine?.stars || 0);
  const [text, setText] = useState(mine?.text || '');
  const [madeIt, setMadeIt] = useState(mine ? mine.madeIt : true);
  const [photo, setPhoto] = useState(mine && isPhoto(mine.photo) ? mine.photo : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!me) return <InlineLogin>Log in to leave a review.</InlineLogin>;
  if (recipe.status !== 'approved') return <p className="small muted">Reviews open once this recipe is published.</p>;
  if (recipe.author === me.id) return <p className="small muted">This is your recipe, so others review it. Answer their questions in the Questions tab.</p>;
  if (mine && !editing) {
    return (
      <div className="inline-login">
        <Sprite name="heart" size={24} />
        <span className="grow small">You reviewed this. You can change your review any time.</span>
        <button type="button" className="btn sm white" onClick={() => setEditing(true)}>Edit my review</button>
      </div>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    if (!stars) return setError('Pick a star rating first.');
    setBusy(true);
    setError('');
    try {
      const res = await addReview(recipe.id, { stars, text: text.trim(), madeIt, photo });
      setEditing(false);
      if (!res.updated) { setStars(0); setText(''); setPhoto(null); }
      notify(res.updated ? 'Review updated' : madeIt ? 'Nice cooking! Review posted' : 'Review posted', 'heart');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="pixel panel review-form" noValidate>
      <div className="row" style={{ marginBottom: 10 }}>
        <Stars value={stars} onChange={(v) => { setStars(v); setError(''); }} size={30} />
        {!stars && <span className="small muted">Tap a star to rate</span>}
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={madeIt} onChange={(e) => setMadeIt(e.target.checked)} /> I made this!</label>
      </div>
      <textarea placeholder="How did it go?" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} aria-label="Review" />
      {error && <span className="field-error" role="alert"><Sprite name="tomato" size={14} /> {error}</span>}
      <div className="row between" style={{ marginTop: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <label className="upload">
            <Sprite name="camera" size={18} /> {photo ? 'Change photo' : 'Add a photo'}
            <input type="file" accept="image/*" onChange={(e) => handleImageInput(e, (src) => { setPhoto(src); setError(''); }, setError)} />
          </label>
          {photo && <><img src={photo} alt="Your upload preview" className="thumb" /><button type="button" className="btn sm white" onClick={() => setPhoto(null)}>Remove</button></>}
        </div>
        <div className="row" style={{ gap: 8 }}>
          {mine && <button type="button" className="btn white" onClick={() => setEditing(false)}>Cancel</button>}
          <button className="btn red" disabled={busy}>{busy ? 'Saving…' : mine ? 'Update review' : 'Post review'}</button>
        </div>
      </div>
    </form>
  );
}

function Questions({ recipe }) {
  const { me, isMod, questions, addQuestion, addAnswer, deleteQuestion, deleteAnswer, notify, userOf } = useStore();
  const canRemove = (userId) => !!me && (userId === me.id || isMod);
  const list = questions.filter((q) => q.recipe === recipe.id);
  const [text, setText] = useState('');
  const [reply, setReply] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState({});

  const ask = async (e) => {
    e.preventDefault();
    if (text.trim().length < 3) return setError({ ask: 'Write a question first.' });
    setBusy('ask'); setError({});
    try {
      await addQuestion(recipe.id, text.trim());
      setText('');
      notify('Question posted', 'sparkle');
    } catch (err) { setError({ ask: err.message }); } finally { setBusy(''); }
  };
  const answer = async (e, q) => {
    e.preventDefault();
    const t = (reply[q.id] || '').trim();
    if (!t) return;
    setBusy(q.id); setError({});
    try {
      await addAnswer(q.id, t);
      setReply((r) => ({ ...r, [q.id]: '' }));
    } catch (err) { setError({ [q.id]: err.message }); } finally { setBusy(''); }
  };

  return (
    <>
      {me ? (
        <form style={{ marginBottom: 16 }} onSubmit={ask} noValidate>
          <div className="row">
            <input type="text" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Ask a question…" aria-label="Your question" style={{ flex: 1, minWidth: 200 }} />
            <button className="btn blue" disabled={busy === 'ask'}>{busy === 'ask' ? 'Posting…' : 'Ask'}</button>
          </div>
          {error.ask && <span className="field-error" role="alert"><Sprite name="tomato" size={14} /> {error.ask}</span>}
        </form>
      ) : <InlineLogin>Log in to ask or answer questions.</InlineLogin>}
      {list.length === 0 && <p className="muted small">No questions yet.</p>}
      {list.map((q) => (
        <div key={q.id} className="review">
          <Avatar userId={q.user} link />
          <div>
            <div className="row" style={{ gap: 8 }}>
              <UserLink userId={q.user} /><span className="small muted">{daysAgo(q.date)}</span>
              {canRemove(q.user) && <RemoveLink what="question" onRemove={() => deleteQuestion(q.id)} />}
            </div>
            <p style={{ margin: '2px 0' }}><b>Q:</b> {q.text}</p>
            {q.answers.map((a) => (
              <div key={a.id} className="answer">
                <UserLink userId={a.user} suffix=":" /> {a.text}
                {canRemove(a.user) && <> <RemoveLink what="answer" onRemove={() => deleteAnswer(a.id)} /></>}
              </div>
            ))}
            {me && (
              <form className="row" style={{ marginTop: 8 }} onSubmit={(e) => answer(e, q)}>
                <input type="text" value={reply[q.id] || ''} maxLength={500} onChange={(e) => setReply({ ...reply, [q.id]: e.target.value })} placeholder="Reply…" aria-label="Answer" style={{ flex: 1, minWidth: 160, padding: '6px 10px' }} />
                <button className="btn sm white" disabled={busy === q.id}>{busy === q.id ? '…' : 'Reply'}</button>
              </form>
            )}
            {error[q.id] && <span className="field-error" role="alert"><Sprite name="tomato" size={14} /> {error[q.id]}</span>}
          </div>
        </div>
      ))}
    </>
  );
}

function RecipeView() {
  const { id } = useParams();
  const { me, isMod, allRecipes, reviews, pantrySet, favourites, toggleFav, notes, setNote, notify, report, deleteRecipe, deleteReview, userOf, requireLogin } = useStore();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const recipe = allRecipes.find((r) => r.id === id);
  const [servings, setServings] = useState(recipe?.servings || 1);
  const [done, setDone] = useState([]);
  const [tab, setTab] = useState('reviews');
  const [sharing, setSharing] = useState(false);
  const [viewer, setViewer] = useState(null); // { images, index }
  const [deleting, setDeleting] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportErr, setReportErr] = useState('');
  const stepPhotos = (recipe?.steps || []).map((s, i) => ({ s, i })).filter(({ s }) => isPhoto(s.photo))
    .map(({ s, i }) => ({ src: s.photo, step: i, title: `Step ${i + 1}`, caption: s.text }));
  const openStep = (stepIdx) => setViewer({ images: stepPhotos, index: Math.max(0, stepPhotos.findIndex((p) => p.step === stepIdx)) });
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
  const author = userOf(recipe.author);
  const isMine = !!me && recipe.author === me.id;
  const canDelete = isMine || isMod;
  const myReview = me ? rs.find((r) => r.user === me.id) : null;
  const unknown = unknownInfo(recipe);
  const firstAppliance = APPLIANCE[recipe.appliances[0]] || { name: 'Appliance', sprite: 'pan' };
  const fav = favourites.includes(recipe.id);
  const required = recipe.ingredients.filter((i) => !i.optional && !ING[i.id]?.always);
  const missing = required.filter((i) => !pantrySet.has(i.id));
  const reqCount = required.length;
  const haveCount = reqCount - missing.length;
  const pie = [
    { label: 'Protein', value: nutrition.protein * 4, grams: nutrition.protein, colour: '#e8574d' },
    { label: 'Carbs', value: nutrition.carbs * 4, grams: nutrition.carbs, colour: '#ffd35c' },
    { label: 'Fat', value: nutrition.fat * 9, grams: nutrition.fat, colour: '#7cb6e0' },
  ];

  return (
    <>
      <div className="back-row"><BackButton to="/explore" label="Recipes" /></div>
      {recipe.status === 'pending' && (
        <div className="status-bar pending" role="status">
          <Sprite name="clock" size={22} />
          <span className="grow">{isMine ? 'Waiting for a moderator. Only you and the moderators can see this recipe for now.' : 'This recipe is waiting for review.'}</span>
          {isMod && <Link to="/admin?tab=queue" className="btn sm">Review it</Link>}
        </div>
      )}
      {recipe.status === 'rejected' && (
        <div className="status-bar rejected" role="status">
          <Sprite name="tomato" size={22} />
          <span className="grow"><b>Needs changes.</b> {recipe.reason || 'A moderator sent this back.'}</span>
          {isMine && <Link to={`/recipe/${recipe.id}/edit`} className="btn sm">Edit and resend</Link>}
        </div>
      )}
      <section className="recipe-hero pixel">
        <div className={`art ${recipe.cover ? 'has-photo' : ''}`} style={{ background: recipe.colour }}
          {...(recipe.cover ? { role: 'button', tabIndex: 0, title: 'View photo', onClick: () => setViewer({ images: [{ src: recipe.cover, title: recipe.title }], index: 0 }), onKeyDown: (e) => e.key === 'Enter' && setViewer({ images: [{ src: recipe.cover, title: recipe.title }], index: 0 }) } : {})}>
          <RecipeArt recipe={recipe} size={160} className={recipe.cover ? '' : 'float'} />
          <span className="tag butter" style={{ position: 'absolute', top: 10, left: 10 }}>{recipe.meal}</span>
        </div>
        <div>
          <div className="chips" style={{ marginBottom: 8 }}>
            {recipe.tags.slice(0, 4).map((t) => <Link key={t} to={`/explore?tag=${t}`} className="tag mint" style={{ textDecoration: 'none' }}>#{t}</Link>)}
          </div>
          <h1 style={{ marginBottom: 8 }}>{recipe.title}</h1>
          <p style={{ fontSize: '1.08rem' }}>{recipe.desc}</p>
          <div className="row small byline">
            <Avatar userId={recipe.author} size={28} link /> <span>by <UserLink userId={recipe.author} /></span>
            <RatingPill value={avgRating(rs)} count={rs.length} />
          </div>
          <ul className="facts">
            <li>
              <Sprite name="clock" size={22} />
              <span><b>{recipe.prep + recipe.cook} min</b><small>{recipe.cook ? `${recipe.prep} prep + ${recipe.cook} cook` : 'no cooking'}</small></span>
            </li>
            <li>
              <Sprite name="coin" size={22} />
              <span><b>{unknown.price.length ? '≈ ' : ''}Rs {costPerServing(recipe)}</b><small title={unknown.price.length ? `No price yet for ${unknown.price.join(', ')}` : undefined}>{unknown.price.length ? 'per serving, some prices unknown' : 'per serving'}</small></span>
            </li>
            <li>
              <Sprite name={firstAppliance.sprite} size={22} />
              <span><b>{firstAppliance.name}</b><small>{recipe.appliances.length > 1 ? `+${recipe.appliances.length - 1} more` : 'appliance'}</small></span>
            </li>
            <li className={`effort-fact tone-${effort.score}`}>
              <Sprite name="flame" size={22} />
              <span><b>{effort.label}</b><small>effort {effort.score}/5</small></span>
            </li>
          </ul>
          <div className="row">
            <button className={`btn ${fav ? 'red' : 'white'}`} onClick={() => toggleFav(recipe.id)} disabled={recipe.status !== 'approved'} aria-pressed={fav}>
              <Sprite name="heart" size={20} /> {fav ? 'Saved' : 'Save'}
            </button>
            <button className="btn" onClick={() => setSharing(true)}><Sprite name="camera" size={20} /> Share card</button>
            {canDelete && (
              <Link to={`/recipe/${recipe.id}/edit`} className="btn white push-right"><Sprite name="hand" size={20} /> Edit</Link>
            )}
            {canDelete && (
              <button type="button" className="btn white danger" onClick={() => setConfirmDelete(true)}>
                <Sprite name="trash" size={20} /> Delete
              </button>
            )}

          </div>
        </div>
      </section>

      <div className="two-col" style={{ marginTop: 26 }}>
        <div className="stack">
          <section className="pixel panel">
            <div className="row between">
              <div>
                <h2 style={{ margin: 0 }}>Ingredients</h2>
                <span className={`small ${haveCount === reqCount ? 'stock-in' : 'muted'}`}>
                  {haveCount === reqCount ? '✓ You have everything' : `You have ${haveCount} of ${reqCount}`}
                </span>
              </div>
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
                    <span className="name">{ing.name}{i.note && <span className="muted small">, {i.note}</span>}</span>
                    <span className="have small">{have ? <span className="stock-in">✓ have</span> : i.optional ? <span className="muted">optional</span> : <span className="stock-out">need</span>}</span>
                  </li>
                );
              })}
            </ul>
            {recipe.utensils?.length > 0 && (
              <div className="row" style={{ marginTop: 14 }}>
                <span className="small px">Utensils:</span>
                {recipe.utensils.map((u) => <span key={u} className="tag lilac">{u}</span>)}
              </div>
            )}
            {recipe.appliances.some((a) => APPLIANCE[a]?.rulesNote) && (
              <div className="notice" style={{ marginTop: 12 }}>Check your hostel allows this appliance.</div>
            )}
          </section>

          <section className="pixel panel">
            <div className="row between" style={{ marginBottom: 6 }}>
              <h2 style={{ margin: 0 }}>Steps</h2>
              {done.length > 0 && (
                <span className="row small" style={{ gap: 8 }}>
                  <b>{done.length}/{recipe.steps.length} done</b>
                  <button className="btn sm white" onClick={() => setDone([])}>Reset</button>
                </span>
              )}
            </div>
            <ol className="steps">
              {recipe.steps.map((s, idx) => (
                <li key={idx} className={done.includes(idx) ? 'done' : ''} title="Click to mark done" onClick={() => setDone((d) => (d.includes(idx) ? d.filter((x) => x !== idx) : [...d, idx]))}>
                  <div>
                    <p style={{ margin: 0 }}>{s.text}</p>
                    {s.tip && <div className="tip"><Sprite name="sparkle" size={18} /> <span>{s.tip}</span></div>}
                  </div>
                  {isPhoto(s.photo) ? (
                    <button type="button" className="step-pic photo" onClick={(e) => { e.stopPropagation(); openStep(idx); }} aria-label={`View photo for step ${idx + 1}`}>
                      <img src={s.photo} alt="" />
                      <span className="zoom-hint" aria-hidden="true">⤢</span>
                    </button>
                  ) : (
                    <div className="step-pic"><Sprite name={s.sprite || recipe.sprite} size={50} /></div>
                  )}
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
              <h3>Notes from <UserLink userId={recipe.author} /></h3>
              <p style={{ margin: 0 }}>{recipe.notes}</p>
            </section>
          )}

          {me && (
            <details className="pixel panel" style={{ background: 'var(--cream)' }} open={!!notes[recipe.id]}>
              <summary className="px" style={{ cursor: 'pointer', fontSize: '1.1rem' }}>My notes <span className="small muted">(only you)</span></summary>
              <textarea style={{ marginTop: 10 }} value={notes[recipe.id] || ''} maxLength={2000} onChange={(e) => setNote(recipe.id, e.target.value)} placeholder="e.g. less water next time" aria-label="My notes" />
              <span className="hint">Saves automatically.</span>
            </details>
          )}

          <section className="pixel panel">
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={tab === 'reviews'} className={tab === 'reviews' ? 'on' : ''} onClick={() => setTab('reviews')}>Reviews ({rs.length})</button>
              <button role="tab" aria-selected={tab === 'qa'} className={tab === 'qa' ? 'on' : ''} onClick={() => setTab('qa')}>Questions</button>
            </div>
            {tab === 'reviews' ? (
              <>
                <ReviewForm key={myReview?.id || 'new'} recipe={recipe} mine={myReview} />
                {rs.length === 0 && <p className="muted small">No reviews yet.</p>}
                {rs.map((r) => (
                  <div key={r.id} className="review">
                    <Avatar userId={r.user} link />
                    <div>
                      <div className="row" style={{ gap: 8 }}>
                        <UserLink userId={r.user} />
                        <Stars value={r.stars} size={14} />
                        {r.madeIt && <span className="tag butter">made it</span>}
                        <span className="small muted">{daysAgo(r.date)}</span>
                        {me && (r.user === me.id || isMod) && <RemoveLink what="review" onRemove={() => deleteReview(r.id)} />}
                      </div>
                      {r.text && <p style={{ margin: '4px 0 0' }}>{r.text}</p>}
                      {r.photo && (
                        isPhoto(r.photo) ? (
                          <button type="button" className="review-photo photo" style={{ background: recipe.colour }} aria-label="View review photo"
                            onClick={() => setViewer({ images: [{ src: r.photo, title: `@${userOf(r.user).handle}`, caption: r.text }], index: 0 })}>
                            <img src={r.photo} alt="" /><span className="zoom-hint" aria-hidden="true">⤢</span>
                          </button>
                        ) : (
                          <div className="review-photo" style={{ background: recipe.colour }}><Sprite name={r.photo} size={60} /></div>
                        )
                      )}
                    </div>
                  </div>
                ))}
              </>
            ) : <Questions recipe={recipe} />}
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
            {unknown.nutrition.length > 0 && <p className="small muted" style={{ margin: '8px 0 0' }}>Not counted yet: {unknown.nutrition.join(', ')}.</p>}
            <p className="disclaimer">Rough estimate, not dietary advice.</p>
          </section>

          {missing.length > 0 && (
          <section className="pixel panel">
            <h2>Where to buy</h2>
            {(
              <ul className="ing-list">
                {missing.map((i) => {
                  const ing = ING[i.id];
                  if (!ing) return null;
                  const best = [...ing.at].filter((a) => SHOP[a.shop]).sort((a, b) => (b.inStock - a.inStock) || a.price - b.price)[0];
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
          )}
          <button className="btn sm white" onClick={() => requireLogin('report a problem') && setReporting(true)}><Sprite name="tomato" size={16} /> Report a problem</button>
        </aside>
      </div>

      {viewer && <Lightbox images={viewer.images} index={viewer.index} onIndex={(index) => setViewer((v) => ({ ...v, index }))} onClose={() => setViewer(null)} />}
      {confirmDelete && (
        <ConfirmDialog title="Delete this recipe?" onCancel={() => !deleting && setConfirmDelete(false)}
          busy={deleting}
          onConfirm={async () => {
            setDeleting(true);
            try {
              const title = recipe.title;
              navigate(isMine ? '/me' : '/explore');
              await deleteRecipe(recipe.id);
              notify(`Deleted "${title}"`, 'pot');
            } catch (err) {
              notify(err.message, 'tomato', 'error');
              setDeleting(false);
            }
          }}>
          <p><b>{recipe.title}</b> and its reviews and questions will be removed. This can't be undone.</p>
        </ConfirmDialog>
      )}
      {sharing && <ShareCard recipe={recipe} onClose={() => setSharing(false)} />}
      {reporting && (
        <Modal label="Report an error" onClose={() => setReporting(false)}>
          <h2>Report a problem</h2>
          <p className="small muted" style={{ marginTop: 0 }}>Wrong amount, missing step, unsafe advice? Tell the moderators.</p>
          <textarea value={reportText} maxLength={500} onChange={(e) => { setReportText(e.target.value); setReportErr(''); }} placeholder="What's wrong?" aria-label="Report details" />
          {reportErr && <span className="field-error" role="alert"><Sprite name="tomato" size={14} /> {reportErr}</span>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn red" disabled={reportBusy} onClick={async () => {
              if (reportText.trim().length < 3) return setReportErr('Tell us what is wrong.');
              setReportBusy(true);
              try {
                await report({ kind: 'error', target: recipe.id, text: reportText.trim() });
                setReportText(''); setReporting(false);
                notify('Thanks! Sent to moderators', 'sparkle');
              } catch (err) { setReportErr(err.message); } finally { setReportBusy(false); }
            }}>{reportBusy ? 'Sending…' : 'Send report'}</button>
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
