import Notifications from '../components/Notifications.jsx';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import ProfileHeader from '../components/ProfileHeader.jsx';
import ThemePicker, { ThemeButton } from '../components/ThemePicker.jsx';
import { ConfirmDialog, LoginPrompt, Modal, RecipeArt, RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCE, HOSTELS, badgeProgress } from '../data/meta.js';
import { BadgeGrid, NextBadge, useProfile } from '../components/Badges.jsx';
import { ING } from '../data/ingredients.js';
import { daysAgo } from '../lib/recipeMath.js';

const STATUS = {
  pending: { label: 'Waiting for review', cls: 'butter' },
  approved: { label: 'Published', cls: 'mint' },
  rejected: { label: 'Needs changes', cls: 'pink' },
};
const AVATARS = ['chefhat', 'egg', 'tea', 'noodles', 'pot', 'apple', 'cookie', 'cupcake', 'donut', 'icecream', 'burger', 'pizza', 'chocolate', 'banana', 'cheese', 'kettle', 'pancakes', 'sandwich', 'smoothie', 'chilli', 'tomato', 'drumstick', 'ricecooker', 'flame'];
const COLOURS = ['#ffd35c', '#f4a3a8', '#cfe8f5', '#d8f0d0', '#e6dcf5', '#ffd9c7', '#ffe9c2', '#bfe3b4'];

const SECTIONS = [
  ['favs', 'Saved', 'heart'], ['mine', 'My recipes', 'book'], ['cooked', 'Cooked', 'plate'],
  ['badges', 'Badges', 'medal'], ['pantry', 'Pantry', 'basket'],
];

function EditProfile({ me, onClose }) {
  const { updateProfile, notify } = useStore();
  const [choosingTheme, setChoosingTheme] = useState(false);
  const [f, setF] = useState({ name: me.name, hostel: HOSTELS.includes(me.hostel) ? me.hostel : '', bio: me.bio || '', sprite: me.sprite, colour: me.colour });
  const [err, setErr] = useState({ msg: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => {
    setF((p) => ({ ...p, [k]: v }));
    setErr((prev) => ({ msg: '', fields: { ...prev.fields, [k]: '' } }));
  };
  const nameErr = f.name.trim().length < 2 ? 'Use at least 2 characters.' : '';

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (nameErr || !f.hostel) {
      setErr({ msg: '', fields: { name: nameErr, hostel: !f.hostel ? 'Choose a hostel.' : '' } });
      e.currentTarget.elements.namedItem(nameErr ? 'name' : 'hostel')?.focus();
      return;
    }
    setBusy(true);
    try {
      await updateProfile({ ...f, name: f.name.trim(), bio: f.bio.trim() });
      notify('Profile updated', 'sparkle');
      onClose();
    } catch (ex) {
      setErr({ msg: ex.message, fields: ex.fields || {} });
    } finally {
      setBusy(false);
    }
  };

  if (choosingTheme) return <ThemePicker onClose={() => setChoosingTheme(false)} />;

  return (
    <Modal label="Edit profile" onClose={onClose} busy={busy}>
      <h2>Edit profile</h2>
      <form onSubmit={save} noValidate className="profile-editor">
        <fieldset disabled={busy}>
          <ThemeButton onClick={() => setChoosingTheme(true)} />
          <div className="me-cover avatar-preview" style={{ '--accent': f.colour }}>
            <span className="avatar" style={{ background: f.colour }}><Sprite name={f.sprite} size={48} /></span>
            <button type="button" className="btn sm white" onClick={() => {
              const pick = (items) => items[Math.floor(Math.random() * items.length)];
              set('sprite', pick(AVATARS.filter((a) => a !== f.sprite)));
              set('colour', pick(COLOURS));
            }}>Shuffle</button>
          </div>
          <div className="avatar-options" role="group" aria-label="Avatar">
            {AVATARS.map((a) => (
              <button key={a} type="button" className={`icon-btn ${f.sprite === a ? 'on' : ''}`} onClick={() => set('sprite', a)} aria-label={`Avatar ${a}`} aria-pressed={f.sprite === a}>
                <Sprite name={a} size={26} />
              </button>
            ))}
          </div>
          <div className="accent-options" role="group" aria-label="Profile colour">
            {COLOURS.map((c, i) => <button key={c} type="button" style={{ background: c }} onClick={() => set('colour', c)} aria-label={['Honey', 'Rose', 'Sky', 'Mint', 'Lilac', 'Peach', 'Cream', 'Leaf'][i]} aria-pressed={f.colour === c} />)}
            <label>Custom <input type="color" value={f.colour} onChange={(e) => set('colour', e.target.value)} /></label>
          </div>
          <label className="field"><span>Name</span>
            <input type="text" name="name" aria-invalid={!!err.fields.name} maxLength={40} value={f.name} onChange={(e) => set('name', e.target.value)} className={err.fields.name ? 'invalid' : undefined} />
            {err.fields.name && <span className="field-error" role="alert">{err.fields.name}</span>}
          </label>
          <label className="field"><span>Hostel</span>
            <select name="hostel" aria-invalid={!!err.fields.hostel} className={err.fields.hostel ? 'invalid' : undefined} value={f.hostel} onChange={(e) => set('hostel', e.target.value)}><option value="" disabled>Choose a hostel</option>{HOSTELS.map((h) => <option key={h}>{h}</option>)}</select>
            {err.fields.hostel && <span className="field-error">{err.fields.hostel}</span>}
          </label>
          <label className="field"><span className="field-head">Bio <small className="count">{f.bio.length}/160</small></span>
            <textarea maxLength={160} value={f.bio} onChange={(e) => set('bio', e.target.value)} placeholder="A line about your cooking" />
          </label>
        </fieldset>
        <div className="edit-save dialog-actions">
          {err.msg && <div className="auth-error" role="alert">{err.msg}</div>}
          <button type="button" className="btn white" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="btn red" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function AccountSettings({ onClose, onLogout }) {
  const { changePassword, deleteAccount, notify } = useStore();
  const navigate = useNavigate();
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [del, setDel] = useState('');
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState(false);

  const savePassword = async (e) => {
    e.preventDefault();
    if (busy) return;
    const fe = {};
    if (!pw.current) fe.current = 'Enter your current password.';
    if (pw.next.length < 8) fe.next = 'Use at least 8 characters.';
    else if (pw.next.length > 100) fe.next = 'Use 100 characters or fewer.';
    else if (pw.next !== pw.again) fe.again = "The two don't match.";
    setErr(fe);
    if (Object.keys(fe).length) return;
    setBusy('pw');
    try {
      await changePassword(pw.current, pw.next);
      setPw({ current: '', next: '', again: '' });
      onClose();
      notify('Password changed', 'check');
    } catch (ex) { setErr({ pw: ex.message, ...(ex.fields || {}) }); } finally { setBusy(''); }
  };

  const removeAccount = async () => {
    setBusy('del');
    try {
      await deleteAccount(del);
      notify('Your account was deleted. Take care!', 'heart');
      navigate('/');
    } catch (ex) { setErr({ del: ex.message }); setConfirming(false); setBusy(''); }
  };
  const editPassword = (key) => (e) => {
    setPw({ ...pw, [key]: e.target.value });
    setErr({ ...err, pw: '', [key]: '', ...(key === 'next' ? { again: '' } : {}) });
  };
  const E = ({ k }) => (err[k] ? <span className="field-error">{err[k]}</span> : null);

  return (
    <Modal label="Account" onClose={onClose} busy={!!busy}>
      <h2>Account</h2>
      <form className="account-form" onSubmit={savePassword} noValidate>
        {err.pw && <div className="auth-error" role="alert"><Sprite name="warning" size={20} /> {err.pw}</div>}
        <label className="field"><span>Current password</span>
          <input type="password" autoComplete="current-password" value={pw.current} disabled={!!busy} onChange={editPassword('current')} className={err.current ? 'invalid' : undefined} /><E k="current" />
        </label>
        <div className="grid two-fields">
          <label className="field"><span>New password</span>
            <input type="password" autoComplete="new-password" value={pw.next} disabled={!!busy} onChange={editPassword('next')} className={err.next ? 'invalid' : undefined} /><E k="next" />
          </label>
          <label className="field"><span>Type it again</span>
            <input type="password" autoComplete="new-password" value={pw.again} disabled={!!busy} onChange={editPassword('again')} className={err.again ? 'invalid' : undefined} /><E k="again" />
          </label>
        </div>
        <div className="dialog-actions account-actions">
          <button type="button" className="btn white" disabled={!!busy} onClick={async () => {
            setBusy('logout');
            try { await onLogout(); } catch (ex) { setErr({ pw: ex.message }); setBusy(''); }
          }}>{busy === 'logout' ? 'Logging out…' : 'Log out'}</button>
          <button type="submit" className="btn" disabled={!!busy}>{busy === 'pw' ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
      <details className="soft-fieldset danger-zone">
        <summary>Delete account</summary>
        <p className="small muted" style={{ marginTop: 0 }}>Your recipes, reviews, questions and photos are removed for good.</p>
        <label className="field"><span>Your password</span>
          <input type="password" autoComplete="current-password" value={del} onChange={(e) => { setDel(e.target.value); setErr({ ...err, del: '' }); }} className={err.del ? 'invalid' : undefined} /><E k="del" />
        </label>
        <button type="button" className="btn white danger" disabled={!del || !!busy} onClick={() => setConfirming(true)}><Sprite name="trash" size={18} /> Delete my account</button>
      </details>
      {confirming && (
        <ConfirmDialog title="Delete your account?" confirmLabel="Delete account" busy={busy === 'del'} onCancel={() => busy !== 'del' && setConfirming(false)} onConfirm={removeAccount}>
          <p>Everything you posted on GIKitchen goes with it. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}

export default function Profile({ inbox }) {
  const { me, recipes, favourites, submitted, pantry, appliances, madeIt, reviews, questions, notify, deleteRecipe, logout } = useStore();
  const [params, setParams] = useSearchParams();
  const awards = inbox.items.filter((n) => n.kind === 'badges').map((n) => n.id).join(',');
  // Badge numbers come from the server; refetch when something I did might change them.
  const { data: profile, error, reload } = useProfile(me?.handle, `${madeIt.length}-${reviews.length}-${submitted.length}-${questions.length}-${awards}-${params.get('tab') === 'badges'}`);
  const navigate = useNavigate();
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [account, setAccount] = useState(false);
  const selected = params.get('tab');
  const tab = SECTIONS.some(([id]) => id === selected) ? selected : 'favs';
  const setTab = (value) => setParams({ tab: value });

  if (!me) {
    return <LoginPrompt title="Your kitchen, saved">Log in to keep favourites, track what you've cooked, and share recipes.</LoginPrompt>;
  }

  const favs = recipes.filter((r) => favourites.includes(r.id));
  const cooked = recipes.filter((r) => madeIt.includes(r.id));

  const counts = {
    favs: favs.length, mine: submitted.length, cooked: cooked.length, pantry: pantry.length,
    badges: profile && badgeProgress(profile.stats).filter((b) => b.earned).length,
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteRecipe(toDelete.id);
      notify(`Deleted "${toDelete.title}"`, 'pot');
      setToDelete(null);
    } catch (err) {
      notify(err.message, 'warning', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <ProfileHeader
        user={me}
        stats={profile?.stats}
        cover={<>
          <Notifications inbox={inbox} />
          <button className="btn sm white account-trigger" onClick={() => setAccount(true)}>Account</button>
        </>}
        actions={<div className="me-actions">
          <button className="btn sm" onClick={() => setEditing(true)}>Edit profile</button>
          <Link to={`/u/${me.handle}`} className="btn white sm">Public profile</Link>
        </div>}
        fallback={error ? <div className="row" role="alert">Couldn't load progress. <button className="btn sm white" onClick={reload}>Retry</button></div>
          : <p role="status" className="small muted">Loading progress…</p>}
      />

      <nav className="me-sections" aria-label="My kitchen">
        {SECTIONS.map(([id, label, icon]) => (
          <button key={id} aria-label={id === 'mine' ? 'Mine, my recipes' : label} aria-current={tab === id ? 'page' : undefined} onClick={() => tab !== id && setTab(id)}>
            <Sprite name={icon} size={24} /><span className={id === 'mine' ? 'me-long' : undefined}>{label}</span>
            {id === 'mine' && <span className="me-short">Mine</span>}{counts[id] != null && <small>{counts[id]}</small>}
          </button>
        ))}
      </nav>
      <div className="me-content mobile-recipes">
          {tab === 'favs' && (favs.length ? <div className="grid">{favs.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
            : <div className="empty pixel"><Sprite name="heart" size={60} /><p className="muted">Tap a recipe’s heart to save it here.</p><Link className="btn white" to="/explore">Explore recipes</Link></div>)}
          {tab === 'cooked' && (cooked.length ? <div className="grid">{cooked.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
            : <div className="empty pixel"><Sprite name="plate" size={60} /><p className="muted">Nothing cooked yet. Tick "I made this!" when you review a recipe.</p><Link className="btn white" to="/pantry">What can I cook?</Link></div>)}
          {tab === 'mine' && (submitted.length ? (
            <div className="stack">
              {submitted.map((r) => (
                <div key={r.id} className="pixel panel row my-recipe">
                  <div className="my-recipe-art" style={{ backgroundColor: r.colour }}><RecipeArt recipe={r} size={50} /></div>
                  <div className="my-recipe-info">
                    <b className="px" style={{ fontSize: '1.15rem' }}>{r.title}</b>
                    <div className="small muted">Sent {daysAgo(r.created)}{r.edited ? ' · edited' : ''} · {r.ingredients.length} ingredients · {r.steps.length} steps</div>
                    {r.status === 'rejected' && r.reason && <div className="small" style={{ marginTop: 4 }}><b>Moderator:</b> {r.reason}</div>}
                  </div>
                  <span className={`tag ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                  <div className="row my-recipe-actions">
                    <Link className="btn sm white" to={`/recipe/${r.id}`}>View</Link>
                    <Link className="btn sm white" to={`/recipe/${r.id}/edit`}>Edit</Link>
                    <button type="button" className="btn sm white danger" onClick={() => setToDelete(r)} aria-label={`Delete ${r.title}`}><Sprite name="trash" size={16} /> Delete</button>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="empty pixel"><Sprite name="book" size={60} /><p className="muted">No recipes yet.</p><Link className="btn" to="/add">Share one</Link></div>)}
          {tab === 'badges' && profile && <div className="stack">
            <NextBadge stats={profile.stats} />
            <section className="pixel panel">
              <h2>Badges</h2>
              <BadgeGrid stats={profile.stats} />
            </section>
          </div>}
          {tab === 'pantry' &&
          <section className="pixel panel">
            <div className="row between"><h2 style={{ margin: 0 }}>My pantry</h2><Link to="/pantry" className="btn sm white">Edit pantry</Link></div>
            <div className="chips" style={{ marginTop: 10 }}>
              {appliances.length === 0 && <span className="small muted">No appliances yet.</span>}
              {appliances.map((a) => APPLIANCE[a] && <span key={a} className="chip static"><Sprite name={APPLIANCE[a].sprite} size={18} /> {APPLIANCE[a].name}</span>)}
            </div>
            <div className="chips" style={{ marginTop: 8 }}>
              {pantry.length === 0 && <span className="small muted">Pantry is empty.</span>}
              {pantry.map((id) => ING[id] && <span key={id} className="pantry-item"><Sprite name={ING[id].sprite} size={20} /> {ING[id].name}</span>)}
            </div>
          </section>}
      </div>

      {toDelete && (
        <ConfirmDialog title="Delete this recipe?" onCancel={() => !deleting && setToDelete(null)} onConfirm={confirmDelete} busy={deleting}>
          <p><b>{toDelete.title}</b> and its reviews and questions will be removed. This can't be undone.</p>
        </ConfirmDialog>
      )}
      {editing && <EditProfile me={me} onClose={() => setEditing(false)} />}
      {account && <AccountSettings onClose={() => setAccount(false)} onLogout={async () => { await logout(); notify('Logged out', 'chefhat'); navigate('/'); }} />}
    </>
  );
}
