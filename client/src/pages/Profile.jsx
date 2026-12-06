import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, ConfirmDialog, LoginPrompt, Modal, RecipeArt, RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCE } from '../data/meta.js';
import { BadgeGrid, LevelBar, NextBadge, StatRow, useProfile } from '../components/Badges.jsx';
import { ING } from '../data/ingredients.js';
import { HOSTELS } from '../data/meta.js';
import { daysAgo } from '../lib/recipeMath.js';

const STATUS = {
  pending: { label: 'Waiting for review', cls: 'butter' },
  approved: { label: 'Published', cls: 'mint' },
  rejected: { label: 'Needs changes', cls: 'pink' },
};
const AVATARS = ['chefhat', 'egg', 'tea', 'noodles', 'pot', 'apple', 'cookie', 'cupcake', 'donut', 'icecream', 'burger', 'pizza', 'chocolate', 'banana', 'cheese', 'kettle'];
const COLOURS = ['#ffd35c', '#f4a3a8', '#cfe8f5', '#d8f0d0', '#e6dcf5', '#ffd9c7', '#ffe9c2', '#bfe3b4'];

function EditProfile({ me, onClose }) {
  const { updateProfile, notify } = useStore();
  const [f, setF] = useState({ name: me.name, hostel: HOSTELS.includes(me.hostel) ? me.hostel : HOSTELS[0], bio: me.bio || '', sprite: me.sprite, colour: me.colour });
  const [err, setErr] = useState({ msg: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const nameErr = f.name.trim().length < 2 ? 'Enter your name.' : '';

  const save = async (e) => {
    e.preventDefault();
    if (nameErr) return setErr({ msg: '', fields: { name: nameErr } });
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

  return (
    <Modal label="Edit profile" onClose={onClose}>
      <h2>Edit profile</h2>
      {err.msg && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {err.msg}</div>}
      <form onSubmit={save} noValidate>
        <div className="row" style={{ gap: 14, marginBottom: 14 }}>
          <span className="avatar" style={{ width: 72, height: 72, background: f.colour }}><Sprite name={f.sprite} size={50} /></span>
          <div className="grow">
            <div className="icon-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(34px, 1fr))' }}>
              {AVATARS.map((a) => (
                <button key={a} type="button" className={`icon-btn ${f.sprite === a ? 'on' : ''}`} style={{ height: 34 }} onClick={() => set('sprite', a)} aria-label={`Avatar ${a}`} aria-pressed={f.sprite === a}>
                  <Sprite name={a} size={22} />
                </button>
              ))}
            </div>
            <div className="chips" style={{ marginTop: 8 }}>
              {COLOURS.map((c) => <button key={c} type="button" className={`chip swatch-chip ${f.colour === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set('colour', c)} aria-label={`Colour ${c}`} aria-pressed={f.colour === c} />)}
            </div>
          </div>
        </div>
        <label className="field"><span>Name</span>
          <input type="text" maxLength={40} value={f.name} onChange={(e) => set('name', e.target.value)} className={err.fields.name ? 'invalid' : undefined} />
          {err.fields.name && <span className="field-error"><Sprite name="tomato" size={14} /> {err.fields.name}</span>}
        </label>
        <label className="field"><span>Hostel</span>
          <select value={f.hostel} onChange={(e) => set('hostel', e.target.value)}>{HOSTELS.map((h) => <option key={h}>{h}</option>)}</select>
        </label>
        <label className="field"><span className="field-head">Bio <small className="count">{f.bio.length}/160</small></span>
          <textarea maxLength={160} value={f.bio} onChange={(e) => set('bio', e.target.value)} placeholder="A line about your cooking" />
        </label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn white" onClick={onClose}>Cancel</button>
          <button className="btn red" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

function AccountSettings({ onClose }) {
  const { changePassword, deleteAccount, notify } = useStore();
  const navigate = useNavigate();
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [del, setDel] = useState('');
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState('');
  const [confirming, setConfirming] = useState(false);

  const savePassword = async (e) => {
    e.preventDefault();
    const fe = {};
    if (!pw.current) fe.current = 'Enter your current password.';
    if (pw.next.length < 8) fe.next = 'Use at least 8 characters.';
    else if (pw.next !== pw.again) fe.again = "The two don't match.";
    setErr(fe);
    if (Object.keys(fe).length) return;
    setBusy('pw');
    try {
      await changePassword(pw.current, pw.next);
      setPw({ current: '', next: '', again: '' });
      notify('Password changed', 'sparkle');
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
  const E = ({ k }) => (err[k] ? <span className="field-error"><Sprite name="tomato" size={14} /> {err[k]}</span> : null);

  return (
    <Modal label="Account" onClose={onClose}>
      <h2>Account</h2>
      <form onSubmit={savePassword} noValidate>
        <h3 style={{ marginBottom: 6 }}>Change password</h3>
        {err.pw && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {err.pw}</div>}
        <label className="field"><span>Current password</span>
          <input type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className={err.current ? 'invalid' : undefined} /><E k="current" />
        </label>
        <div className="grid two-fields">
          <label className="field"><span>New password</span>
            <input type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={err.next ? 'invalid' : undefined} /><E k="next" />
          </label>
          <label className="field"><span>Type it again</span>
            <input type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} className={err.again ? 'invalid' : undefined} /><E k="again" />
          </label>
        </div>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" disabled={busy === 'pw'}>{busy === 'pw' ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>
      <div className="soft-fieldset danger-zone">
        <h3 style={{ marginBottom: 4 }}>Delete account</h3>
        <p className="small muted" style={{ marginTop: 0 }}>Your recipes, reviews, questions and photos are removed for good.</p>
        <label className="field"><span>Your password</span>
          <input type="password" autoComplete="current-password" value={del} onChange={(e) => { setDel(e.target.value); setErr({ ...err, del: '' }); }} className={err.del ? 'invalid' : undefined} /><E k="del" />
        </label>
        <button type="button" className="btn white danger" disabled={!del} onClick={() => setConfirming(true)}><Sprite name="trash" size={18} /> Delete my account</button>
      </div>
      {confirming && (
        <ConfirmDialog title="Delete your account?" confirmLabel="Delete account" busy={busy === 'del'} onCancel={() => busy !== 'del' && setConfirming(false)} onConfirm={removeAccount}>
          <p>Everything you posted on GIKitchen goes with it. This can't be undone.</p>
        </ConfirmDialog>
      )}
    </Modal>
  );
}

export default function Profile() {
  const { me, isMod, isAdmin, recipes, favourites, submitted, pantry, appliances, madeIt, reviews, questions, notify, deleteRecipe, logout } = useStore();
  // Badge numbers come from the server; refetch when something I did might change them.
  const { data: profile } = useProfile(me?.handle, `${madeIt.length}-${reviews.length}-${submitted.length}-${questions.length}`);
  const navigate = useNavigate();
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [account, setAccount] = useState(false);
  const [params] = useSearchParams();
  const [tab, setTab] = useState('favs');
  const urlTab = params.get('tab');
  useEffect(() => { if (['favs', 'mine', 'cooked'].includes(urlTab)) setTab(urlTab); }, [urlTab]);

  if (!me) {
    return <LoginPrompt title="Your kitchen, saved">Log in to keep favourites, track what you've cooked, and share recipes.</LoginPrompt>;
  }

  const favs = recipes.filter((r) => favourites.includes(r.id));
  const cooked = recipes.filter((r) => madeIt.includes(r.id));

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteRecipe(toDelete.id);
      notify(`Deleted "${toDelete.title}"`, 'pot');
      setToDelete(null);
    } catch (err) {
      notify(err.message, 'tomato', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <section className="pixel panel row profile-head">
        <Avatar userId={me.id} size={96} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ marginBottom: 2 }}>{me.name}</h1>
          <p className="muted" style={{ margin: 0 }}>@{me.handle} · {me.hostel}{isMod && <span className="tag mint" style={{ marginLeft: 8 }}>{isAdmin ? 'Admin' : 'Moderator'}</span>}</p>
          {me.bio ? <p style={{ margin: '6px 0 0' }}>{me.bio}</p>
            : <button type="button" className="btn sm white" style={{ marginTop: 8 }} onClick={() => setEditing(true)}>Add a short bio</button>}
          {profile && <LevelBar stats={profile.stats} />}
        </div>
        <div className="row profile-actions">
          <button type="button" className="btn sm" onClick={() => setEditing(true)}>Edit profile</button>
          <Link to={`/u/${me.handle}`} className="btn white sm">See public profile</Link>
          <button type="button" className="btn white sm" onClick={() => setAccount(true)}>Password & account</button>
          <button type="button" className="btn white sm" onClick={async () => { await logout(); notify('Logged out', 'chefhat'); navigate('/'); }}>Log out</button>
        </div>
      </section>

      {profile && <StatRow stats={profile.stats} />}

      <div className="two-col" style={{ marginTop: 26 }}>
        <div>
          <div className="tabs" role="tablist">
            {[['favs', `Favourites (${favs.length})`], ['mine', `My recipes (${submitted.length})`], ['cooked', `Cooked (${cooked.length})`]].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          {tab === 'favs' && (favs.length ? <div className="grid">{favs.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
            : <div className="empty pixel"><Sprite name="heart" size={60} /><p className="muted">No favourites yet. Tap the heart on any recipe to save it here.</p><Link className="btn white" to="/explore">Find some</Link></div>)}
          {tab === 'cooked' && (cooked.length ? <div className="grid">{cooked.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
            : <div className="empty pixel"><Sprite name="chefhat" size={60} /><p className="muted">Nothing cooked yet. Tick "I made this!" when you review a recipe.</p><Link className="btn white" to="/pantry">What can I cook?</Link></div>)}
          {tab === 'mine' && (submitted.length ? (
            <div className="stack">
              {submitted.map((r) => (
                <div key={r.id} className="pixel panel row my-recipe">
                  <div className="my-recipe-art" style={{ background: r.colour }}><RecipeArt recipe={r} size={50} /></div>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <b className="px" style={{ fontSize: '1.15rem' }}>{r.title}</b>
                    <div className="small muted">Sent {daysAgo(r.created)}{r.edited ? ' · edited' : ''} · {r.ingredients.length} ingredients · {r.steps.length} steps</div>
                    {r.status === 'rejected' && r.reason && <div className="small" style={{ marginTop: 4 }}><b>Moderator:</b> {r.reason}</div>}
                  </div>
                  <span className={`tag ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Link className="btn sm white" to={`/recipe/${r.id}`}>View</Link>
                    <Link className="btn sm white" to={`/recipe/${r.id}/edit`}>Edit</Link>
                    <button type="button" className="btn sm white danger" onClick={() => setToDelete(r)} aria-label={`Delete ${r.title}`}><Sprite name="trash" size={16} /> Delete</button>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="empty pixel"><Sprite name="sparkle" size={60} /><p className="muted">No recipes yet.</p><Link className="btn" to="/add">Share one</Link></div>)}
        </div>

        <aside className="stack">
          {profile && <NextBadge stats={profile.stats} />}
          <section className="pixel panel">
            <h2>Badges</h2>
            {profile ? <BadgeGrid stats={profile.stats} compact /> : <p className="small muted">Loading…</p>}
          </section>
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
          </section>
        </aside>
      </div>

      {toDelete && (
        <ConfirmDialog title="Delete this recipe?" onCancel={() => !deleting && setToDelete(null)} onConfirm={confirmDelete} busy={deleting}>
          <p><b>{toDelete.title}</b> and its reviews and questions will be removed. This can't be undone.</p>
        </ConfirmDialog>
      )}
      {editing && <EditProfile me={me} onClose={() => setEditing(false)} />}
      {account && <AccountSettings onClose={() => setAccount(false)} />}
    </>
  );
}
