import PostLike, { discussionLink } from '../components/PostLike.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, BackButton, ConfirmDialog, UserLink, EffortFlames, Lightbox, Modal, PieChart, RecipeArt, SaveButton, Stars } from '../components/ui.jsx';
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
            try { await onRemove(); notify(`Removed the ${what}`, 'trash'); setAsking(false); } catch (err) { notify(err.message, 'warning', 'error'); setBusy(false); }
          }}>
          <p>{what === 'reply' ? "It can't be brought back." : 'This also removes its replies and likes.'}</p>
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
      <Sprite name="key" size={26} />
      <span className="grow">{children}</span>
      <Link className="btn sm" to={`/login?next=${next}`}>Log in</Link>
    </div>
  );
}

function ReviewForm({ recipe, mine }) {
  const { me, addReview, notify } = useStore();
  const [editing, setEditing] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [stars, setStars] = useState(mine?.stars || 0);
  const [text, setText] = useState(mine?.text || '');
  const [madeIt, setMadeIt] = useState(mine ? mine.madeIt : true);
  const [photo, setPhoto] = useState(mine && isPhoto(mine.photo) ? mine.photo : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!me) return <InlineLogin>Log in to leave a review.</InlineLogin>;
  if (recipe.status !== 'approved') return <p className="small muted">Reviews open once this recipe is published.</p>;
  if (recipe.author === me.id) return null;
  if (!editing) return (
    <button type="button" className="btn sm write-review" onClick={() => setEditing(true)}>
      {mine ? 'Edit my review' : 'Write a review'}
    </button>
  );

  const submit = async (e) => {
    e.preventDefault();
    if (busy || processing) return;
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
      {error && <span className="field-error" role="alert">{error}</span>}
      <div className="row between" style={{ marginTop: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <label className="upload">
            <Sprite name="camera" size={18} /> {photo ? 'Change photo' : 'Add a photo'}
            <input type="file" accept="image/*" disabled={busy || processing} onChange={async (event) => {
              setProcessing(true);
              try {
                await handleImageInput(event, (src) => { setPhoto(src); setError(''); }, setError);
              } finally {
                setProcessing(false);
              }
            }} />
          </label>
          {photo && <><img src={photo} alt="Your upload preview" className="thumb" /><button type="button" className="btn sm white" disabled={busy || processing} onClick={() => setPhoto(null)}>Remove</button></>}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn white" disabled={busy || processing} onClick={() => {
            setStars(mine?.stars || 0);
            setText(mine?.text || '');
            setPhoto(isPhoto(mine?.photo) ? mine.photo : null);
            setMadeIt(mine?.madeIt ?? true);
            setError('');
            setEditing(false);
          }}>Cancel</button>
          <button className="btn red" disabled={busy || processing}>{processing ? 'Preparing photo…' : busy ? 'Saving…' : mine ? 'Update review' : 'Post review'}</button>
        </div>
      </div>
    </form>
  );
}

function Thread({ post, recipe, kind }) {
  const { me, isMod, addAnswer, deleteAnswer, addReviewReply, deleteReviewReply, requireLogin } = useStore();
  const [params] = useSearchParams();
  const review = kind === 'reviews';
  const items = review ? post.replies : post.answers;
  const group = review ? 'replies' : 'answers';
  const targeted = params.get('kind') === group && items.some((a) => String(a.id) === params.get('activity'));
  const [expanded, setExpanded] = useState(null);
  const showAll = expanded ?? (targeted || (review && params.get('kind') === kind && params.get('activity') === String(post.id)));
  const preview = review ? 0 : 1;
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const published = recipe.status === 'approved';
  const canReply = !review || published;
  const count = items.length;
  const label = count === 1 ? '1 reply' : count + ' replies';

  async function send(e) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    setError('');
    try {
      await (review ? addReviewReply : addAnswer)(post.id, text.trim());
      setText('');
      setExpanded(true);
      setWriting(false);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <>
    <div className="post-actions">
      {published && <PostLike kind={kind} post={post} />}
      {canReply && !writing && <button type="button" className="reply-toggle" onClick={() => {
        if (!requireLogin('reply', discussionLink(recipe.id, kind, post.id))) return;
        setExpanded(true);
        setWriting(true);
      }}>Reply</button>}
      {count > preview && <button type="button" className="thread-toggle" aria-expanded={showAll}
        aria-label={(showAll ? 'Collapse ' : 'Show all ') + label}
        onClick={() => setExpanded(!showAll)}>{label}</button>}
    </div>
    {(showAll ? items : items.slice(0, preview)).map((a) => (
      <div key={a.id} id={group + '-' + a.id} className="answer">
        <div className="post-meta">
          <UserLink userId={a.user} />
          {a.user === recipe.author && <span className="tag butter">Author</span>}
          <span className="small muted">{daysAgo(a.date)}</span>
          {me && (me.id === a.user || isMod) && <RemoveLink what="reply"
            onRemove={() => review ? deleteReviewReply(post.id, a.id) : deleteAnswer(a.id)} />}
        </div>
        <p>{a.text}</p>
      </div>
    ))}
    {writing && <form className="reply-form" onSubmit={send}>
      <textarea autoFocus aria-label="Your reply" rows={2} maxLength={500} value={text}
        placeholder="Write a reply…" disabled={busy} onChange={(e) => { setText(e.target.value); setError(''); }} />
      {error && <span className="field-error" role="alert">{error}</span>}
      <div className="row">
        <button className="btn sm white" type="button" disabled={busy} onClick={() => { setWriting(false); setError(''); }}>Cancel</button>
        <button className="btn sm" disabled={busy || !text.trim()}>{busy ? 'Posting…' : 'Post reply'}</button>
      </div>
    </form>}
  </>;
}

function Questions({ recipe }) {
  const [params] = useSearchParams();
  const { me, isMod, questions, addQuestion, deleteQuestion, notify } = useStore();
  const canRemove = (userId) => !!me && (userId === me.id || isMod);
  const list = questions.filter((q) => q.recipe === recipe.id);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState({});

  const ask = async (e) => {
    e.preventDefault();
    if (text.trim().length < 3) return setError({ ask: 'Write a question first.' });
    setBusy('ask'); setError({});
    try {
      await addQuestion(recipe.id, text.trim());
      setText('');
      notify('Question posted', 'question');
    } catch (err) { setError({ ask: err.message }); } finally { setBusy(''); }
  };
  return (
    <>
      {me ? (
        <form style={{ marginBottom: 16 }} onSubmit={ask} noValidate>
          <div className="row">
            <input type="text" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Ask a question…" aria-label="Your question" style={{ flex: 1, minWidth: 200 }} />
            <button className="btn blue" disabled={busy === 'ask'}>{busy === 'ask' ? 'Posting…' : 'Ask'}</button>
          </div>
          {error.ask && <span className="field-error" role="alert">{error.ask}</span>}
        </form>
      ) : <InlineLogin>Log in to ask or answer questions.</InlineLogin>}
      {list.length === 0 && <p className="muted small">No questions yet.</p>}
      {list.map((q) => (
        <div key={q.id} id={`questions-${q.id}`} className="review">
          <Avatar userId={q.user} link />
          <div>
            <div className="post-meta">
              <UserLink userId={q.user} /><span className="small muted">{daysAgo(q.date)}</span>
              {canRemove(q.user) && <RemoveLink what="question" onRemove={() => deleteQuestion(q.id)} />}
            </div>
            <p className="post-body">{q.text}</p>
            <Thread key={params.toString()} recipe={recipe} kind="questions" post={q} />
          </div>
        </div>
      ))}
    </>
  );
}

function RecipeView() {
  const { id } = useParams();
  const { me, isMod, allRecipes, reviews, pantrySet, notes, setNote, notify, report, deleteRecipe, deleteReview, userOf, requireLogin } = useStore();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const recipe = allRecipes.find((r) => r.id === id);
  const [servings, setServings] = useState(recipe?.servings || 1);
  const [done, setDone] = useState([]);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (!params.has('activity')) return;
    const target = document.getElementById(params.get('kind') + '-' + params.get('activity'));
    const section = target || document.getElementById('recipe-discussion');
    section?.scrollIntoView({ block: 'center' });
    target?.classList.add('activity-target');
    return () => target?.classList.remove('activity-target');
  }, [params, id]);
  const tab = params.get('tab') === 'qa' ? 'qa' : 'reviews';
  const setTab = (value) => setParams({ tab: value }, { replace: true });
  const reviewsTab = useRef(null);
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
        <Sprite name="search" size={80} />
        <h2>Recipe not found</h2>
        <Link to="/explore" className="btn">Explore recipes</Link>
      </div>
    );
  }

  const scale = servings / recipe.servings;
  const effort = effortIndex(recipe);
  const nutrition = nutritionPerServing(recipe);
  const rs = reviews.filter((r) => r.recipe === recipe.id);
  const showReviews = () => {
    setTab('reviews');
    reviewsTab.current?.focus({ preventScroll: true });
    reviewsTab.current?.scrollIntoView({ block: 'start' });
  };
  const isMine = !!me && recipe.author === me.id;
  const canManage = isMine || isMod;
  const myReview = me ? rs.find((r) => r.user === me.id) : null;
  const unknown = unknownInfo(recipe);
  const appliances = recipe.appliances.map((id) => APPLIANCE[id]).filter(Boolean);
  const cost = costPerServing(recipe);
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
          <Sprite name="warning" size={22} />
          <span className="grow"><b>Needs changes.</b> {recipe.reason || 'A moderator sent this back.'}</span>
          {isMine && <Link to={`/recipe/${recipe.id}/edit`} className="btn sm">Edit and resend</Link>}
        </div>
      )}
      <section className="recipe-hero pixel">
        <div className={`art ${recipe.cover ? 'has-photo' : ''}`} style={{ backgroundColor: recipe.colour }}>
          <RecipeArt recipe={recipe} size={154} className={recipe.cover ? '' : 'float'} loading="eager" />
          {recipe.cover && (
            <button type="button" aria-label="View recipe photo" className="view-cover"
              onClick={() => setViewer({ images: [{ src: recipe.cover, title: recipe.title }], index: 0 })} />
          )}
        </div>
        <div className="recipe-heading">
          <Link className="tag butter" to={`/explore?meal=${encodeURIComponent(recipe.meal)}`}>{recipe.meal}</Link>
          <h1>{recipe.title}</h1>
        </div>
        <div className="recipe-summary">
          {recipe.desc && <p>{recipe.desc}</p>}
          <div className="recipe-meta">
            <div className="byline">
              <Avatar userId={recipe.author} size={28} link />
              <UserLink userId={recipe.author} />
              <button type="button" className="recipe-rating" onClick={showReviews}>
                <Sprite name="star" size={18} />
                {rs.length ? <><b>{avgRating(rs).toFixed(1)}</b> <span>{rs.length} review{rs.length === 1 ? '' : 's'}</span></> : <span>Reviews</span>}
              </button>
            </div>
            {recipe.tags.length > 0 && (
              <div className="recipe-tags">
                {recipe.tags.slice(0, 4).map((t) => <Link key={t} to={`/explore?tag=${encodeURIComponent(t)}`}>#{t}</Link>)}
              </div>
            )}
          </div>
          <ul className="facts">
            <li><Sprite name="clock" size={22} /> <b>{recipe.prep + recipe.cook} min</b></li>
            <li>
              <Sprite name="coin" size={22} />
              {unknown.price.length && !cost ? <b>Price unknown</b> : (
                <span><b>{unknown.price.length ? '≈ ' : ''}Rs {cost}</b> <small>/ serving</small></span>
              )}
            </li>
            <li>
              <Sprite name={appliances[0]?.sprite || 'hand'} size={22} />
              <b>{appliances.map((a) => a.name).join(' + ') || 'No appliance'}</b>
            </li>
            <li><Sprite name="flame" size={22} /> <b>{effort.label}</b></li>
          </ul>
          {unknown.price.length > 0 && cost > 0 && (
            <p className="small muted">Price excludes {unknown.price.join(', ')}.</p>
          )}
          <div className="recipe-actions">
            <SaveButton recipe={recipe} />
            <button className="btn" onClick={() => setSharing(true)}>Share</button>
            {canManage && (
              <>
                <Link to={`/recipe/${recipe.id}/edit`} className="btn white">Edit</Link>
                <button type="button" className="btn white danger" onClick={() => setConfirmDelete(true)}>Delete</button>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="two-col recipe-body">
        <div className="stack">
          <section className="pixel panel">
            <div className="row between">
              <div>
                <h2 style={{ margin: 0 }}>Ingredients</h2>
                <span className={`small ${haveCount === reqCount ? 'stock-in' : 'muted'}`}>
                  {haveCount === reqCount ? '✓ You have everything' : `You have ${haveCount} of ${reqCount}`}
                </span>
              </div>
              <div className="scaler" role="group" aria-label="Servings">
                <span className="small">Servings</span>
                <button className="btn sm white" onClick={() => setServings((s) => Math.max(1, s - 1))} aria-label="Fewer servings" disabled={servings <= 1}>−</button>
                <b aria-live="polite">{servings}</b>
                <button className="btn sm white" onClick={() => setServings((s) => Math.min(12, s + 1))} aria-label="More servings" disabled={servings >= 12}>+</button>
              </div>
            </div>
            <ul className="ing-list" style={{ marginTop: 10 }}>
              {recipe.ingredients.map((i) => {
                const ing = ING[i.id];
                if (!ing) return null;
                const have = ing.always || pantrySet.has(i.id);
                return (
                  <li key={i.id}>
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
              <div>
                <h2 style={{ margin: 0 }}>Steps</h2>
                <span className="small muted">
                  {[recipe.prep && `${recipe.prep} min prep`, recipe.cook ? `${recipe.cook} min cook` : 'No cooking'].filter(Boolean).join(' · ')}
                </span>
              </div>
              {done.length > 0 && (
                <span className="row small" style={{ gap: 8 }}>
                  <b>{done.length}/{recipe.steps.length} done</b>
                  <button className="btn sm white" onClick={() => setDone([])}>Reset</button>
                </span>
              )}
            </div>
            <ol className="steps">
              {recipe.steps.map((s, idx) => (
                <li key={idx} className={done.includes(idx) ? 'done' : ''}>
                  <button type="button" className="step-toggle" aria-label={`Step ${idx + 1} complete`} aria-pressed={done.includes(idx)}
                    onClick={() => setDone((d) => d.includes(idx) ? d.filter((x) => x !== idx) : [...d, idx])}>
                    {done.includes(idx) ? (
                      <span className="step-check" aria-hidden="true">
                        <svg width="24" height="24" viewBox="0 0 12 12" shapeRendering="crispEdges">
                          <path fill="currentColor" d="M1 5h2v2h2V6h1V5h1V4h1V3h1V2h2v3h-1v1H9v1H8v1H7v1H6v1H4V9H3V8H2V7H1z" />
                        </svg>
                        {done.length === recipe.steps.length && done.at(-1) === idx && (
                          <span className="finish-burst"><i /><i /><i /></span>
                        )}
                      </span>
                    ) : idx + 1}
                  </button>
                  <div>
                    <p style={{ margin: 0 }}>{s.text}</p>
                    {s.tip && <div className="tip"><Sprite name="bulb" size={18} /> <span>{s.tip}</span></div>}
                  </div>
                  {isPhoto(s.photo) ? (
                    <button type="button" className="step-pic photo" onClick={() => openStep(idx)} aria-label={`View photo for step ${idx + 1}`}>
                      <img src={s.photo} alt="" loading="lazy" decoding="async" />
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
            <div id="recipe-discussion" className="tabs" role="tablist">
              <button ref={reviewsTab} role="tab" aria-selected={tab === 'reviews'} className={tab === 'reviews' ? 'on' : ''} onClick={() => setTab('reviews')}>Reviews ({rs.length})</button>
              <button role="tab" aria-selected={tab === 'qa'} className={tab === 'qa' ? 'on' : ''} onClick={() => setTab('qa')}>Questions</button>
            </div>
            {tab === 'reviews' ? (
              <>
                <ReviewForm key={myReview?.id || 'new'} recipe={recipe} mine={myReview} />
                {rs.length === 0 && <p className="muted small">No reviews yet.</p>}
                {rs.map((r) => (
                  <div key={r.id} id={`reviews-${r.id}`} className="review">
                    <Avatar userId={r.user} link />
                    <div>
                      <div className="post-meta">
                        <UserLink userId={r.user} />
                        <Stars value={r.stars} size={14} />
                        {r.madeIt && <span className="tag butter">made it</span>}
                        <span className="small muted">{daysAgo(r.date)}</span>
                        {me && (r.user === me.id || isMod) && <RemoveLink what="review" onRemove={() => deleteReview(r.id)} />}
                      </div>
                      {r.text && <p style={{ margin: '4px 0 0' }}>{r.text}</p>}
                      {r.photo && (
                        isPhoto(r.photo) ? (
                          <button type="button" className="review-photo photo" style={{ backgroundColor: recipe.colour }} aria-label="View review photo"
                            onClick={() => setViewer({ images: [{ src: r.photo, title: userOf(r.user).name, caption: r.text }], index: 0 })}>
                            <img src={r.photo} alt="" loading="lazy" decoding="async" /><span className="zoom-hint" aria-hidden="true">⤢</span>
                          </button>
                        ) : (
                          <div className="review-photo" style={{ backgroundColor: recipe.colour }}><Sprite name={r.photo} size={60} /></div>
                        )
                      )}
                      <Thread key={params.toString()} recipe={recipe} kind="reviews" post={r} />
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
            <h2>Nutrition <span className="small muted">per serving</span></h2>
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
          <button className="btn sm white" onClick={() => requireLogin('report a problem') && setReporting(true)}>Report a problem</button>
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
              await deleteRecipe(recipe.id);
              navigate(isMine ? '/me' : '/explore', { replace: true });
              notify(`Deleted "${title}"`, 'pot');
            } catch (err) {
              notify(err.message, 'warning', 'error');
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
          {reportErr && <span className="field-error" role="alert">{reportErr}</span>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn red" disabled={reportBusy} onClick={async () => {
              if (reportText.trim().length < 3) return setReportErr('Tell us what is wrong.');
              setReportBusy(true);
              try {
                await report({ kind: 'error', target: recipe.id, text: reportText.trim() });
                setReportText(''); setReporting(false);
                notify('Thanks! Sent to moderators', 'flag');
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
