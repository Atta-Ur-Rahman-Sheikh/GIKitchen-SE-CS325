import { useState } from 'react';
import { Modal, ConfirmDialog } from './ui.jsx';
import BadgeArt from '../pixel/BadgeMedal.jsx';
import { BadgeCard } from './Badges.jsx';
import { BADGE_STATS, RARITIES } from '../data/meta.js';
import Sprite from '../pixel/Sprite.jsx';
import { BADGE_ICONS } from '../pixel/sprites.js';
import { api } from '../lib/api.js';
import { useStore } from '../state/store.jsx';

const blank = { name: '', desc: '', rarity: 'Common', stat: 'manual', goal: 1, sprite: 'medal', active: true };
const rule = (b) => BADGE_STATS[b.stat] + (b.stat === 'manual' ? '' : ' · ' + b.goal);

function Editor({ badge, close, save, busy, error }) {
  const [draft, setDraft] = useState(badge || blank);
  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  const title = badge ? 'Edit badge' : 'New badge';
  return <Modal label={title} onClose={close} busy={busy}>
    <h2>{title}</h2>
    <form className="badge-editor" onSubmit={(e) => {
      e.preventDefault();
      save({ ...draft, goal: draft.stat === 'manual' ? 1 : Number(draft.goal) });
    }}>
      <BadgeCard badge={{ ...draft, name: draft.name || 'Badge name', earned: true, awarded: draft.stat === 'manual' }} />
      <div className="badge-fields">
        <label>Name<input type="text" required minLength={2} maxLength={40} value={draft.name} onChange={(e) => set('name', e.target.value)} /></label>
        <label>Description<textarea required minLength={3} maxLength={150} value={draft.desc} placeholder="What makes this badge special?" onChange={(e) => set('desc', e.target.value)} /></label>
        <label>Rarity<select value={draft.rarity} onChange={(e) => set('rarity', e.target.value)}>
          {RARITIES.map((r) => <option key={r}>{r}</option>)}
        </select></label>
      </div>
      <details className="badge-icons">
        <summary>Choose icon · {draft.sprite}</summary>
        <div>{BADGE_ICONS.map((icon) => <button key={icon} type="button" aria-label={icon} title={icon}
          aria-pressed={icon === draft.sprite} onClick={() => set('sprite', icon)}><Sprite name={icon} size={26} /></button>)}</div>
      </details>
      <label>How to earn<select value={draft.stat} onChange={(e) => set('stat', e.target.value)}>
        {Object.entries(BADGE_STATS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {draft.stat !== 'manual' && <label>Goal<input type="number" min="1" max="100000" step="1" required value={draft.goal} onChange={(e) => set('goal', e.target.value)} /></label>}
      {badge && (draft.stat !== badge.stat || +draft.goal !== badge.goal) &&
        <small role="status">Changing the rule recalculates earned badges for everyone. Manual awards stay.</small>}
      <label><input type="checkbox" checked={draft.active} onChange={(e) => set('active', e.target.checked)} /> Show on profiles</label>
      {!draft.active && <small>Hidden badges keep their awards. You can restore them here.</small>}
      {error && <span role="alert" className="field-error">{error}</span>}
      <div className="row">
        <button type="button" className="btn sm white" disabled={busy} onClick={close}>Cancel</button>
        <button className="btn sm" disabled={busy}>{busy ? 'Saving…' : badge ? 'Save changes' : 'Create badge'}</button>
      </div>
    </form>
  </Modal>;
}

function Awards({ badge, close, change, busy, error }) {
  const { users } = useStore();
  const [search, setSearch] = useState('');
  const [selected, select] = useState(null);
  const [limit, setLimit] = useState(25);
  const [message, setMessage] = useState('');
  const q = search.trim().toLowerCase();
  const members = Object.values(users).filter((u) =>
    q ? (u.name + ' ' + u.handle).toLowerCase().includes(q) : badge.recipients.includes(u.id));
  const revoke = selected && badge.recipients.includes(selected.id);
  return <Modal label="Manage awards" onClose={close} busy={busy}>
    <h2>Manage awards</h2>
    <div className="award-person"><BadgeArt badge={badge} /><b>{badge.name}</b></div>
    {message && <p role="status" className="tag mint">{message}</p>}
    {selected ? <>
      <p>{revoke ? 'Remove this award from' : 'Give this badge to'} <b>{selected.name}</b> (@{selected.handle})?</p>
      {revoke && badge.stat !== 'manual' && <p className="small">They keep the badge if they meet its goal.</p>}
      <div className="row">
        <button className="btn sm white" disabled={busy} onClick={() => select(null)}>Back</button>
        <button className="btn sm" disabled={busy} onClick={async () => {
          if (await change(selected, revoke)) {
            setMessage((revoke ? 'Award removed from ' : 'Badge given to ') + selected.name);
            select(null);
            setSearch('');
          }
        }}>{busy ? 'Saving…' : revoke ? 'Revoke award' : 'Give badge'}</button>
      </div>
    </> : <>
      <input type="search" placeholder="Find by name or registration" aria-label="Find a member" value={search} onChange={(e) => { setSearch(e.target.value); setMessage(''); setLimit(25); }} />
      <p className="small muted">{q ? 'Search results' : 'Manual awards'} ({members.length})</p>
      {members.slice(0, limit).map((u) => {
        const given = badge.recipients.includes(u.id);
        return <div className="award-person" key={u.id}>
          <span><b>{u.name}</b><br /><small>@{u.handle}</small></span>
          <button className="btn sm white" disabled={busy || (!given && !badge.active)} onClick={() => { setMessage(''); select(u); }}>{given ? 'Revoke' : 'Give'}</button>
        </div>;
      })}
      {members.length > limit && <button className="btn sm white" onClick={() => setLimit(limit + 25)}>Show more</button>}
      {!badge.active && <p>Show this badge on profiles to give new awards.</p>}
    </>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </Modal>;
}

export default function ManageBadges({ badges, reload }) {
  const { notify } = useStore();
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const badge = badges.find((b) => b.id === dialog?.id);
  const open = (mode, b) => { setError(''); setDialog(mode ? { mode, id: b?.id } : null); };
  const close = () => open(null);
  const props = { badge, close, error, busy };
  const matches = badges.filter((b) => [b.name, b.rarity, rule(b)].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  async function mutate(method, body, msg, member) {
    if (busy) return false;
    setBusy(true);
    setError('');
    try {
      const path = '/admin/badges' + (badge ? '/' + badge.id : '') + (member ? '/awards/' + encodeURIComponent(member.id) : '');
      await api(path, { method, body });
      await reload();
      if (!member) { close(); setSearch(''); }
      if (!member) notify(msg, 'medal');
      return true;
    } catch (err) {
      setError(err.status === 409 ? 'That badge name is already in use.' : err.message);
      return false;
    } finally { setBusy(false); }
  }
  return <section className="pixel panel badge-admin">
    <div className="row between">
      <input type="search" aria-label="Search badges" placeholder="Search badges or rarity" value={search} onChange={(e) => setSearch(e.target.value)} />
      <button className="btn sm" onClick={() => open('edit')}>+ New badge</button>
    </div>
    {!matches.length && <p className="muted">No badges found.</p>}
    {matches.map((b) => <article key={b.id} className="badge-entry">
      <BadgeArt badge={b} />
      <div><b>{b.name}</b> <span className="rarity" data-tier={b.rarity}>{b.rarity}</span> {!b.active && <span className="tag">Hidden</span>}
        <div className="small muted">{rule(b)}</div>
      </div>
      <div className="row">
        <button className="btn sm" onClick={() => open('award', b)}>{b.recipients.length ? 'Awards (' + b.recipients.length + ')' : 'Give badge'}</button>
        <button className="btn sm white" onClick={() => open('edit', b)}>Edit</button>
        <button className="btn sm white" aria-label={'Delete ' + b.name} onClick={() => open('delete', b)}><Sprite name="trash" size={18} /></button>
      </div>
    </article>)}
    {dialog?.mode === 'edit' && <Editor {...props} save={(draft) => mutate(badge ? 'PUT' : 'POST', draft, 'Badge saved')} />}
    {dialog?.mode === 'award' && badge && <Awards {...props} change={(u, revoke) =>
      mutate(revoke ? 'DELETE' : 'PUT', undefined, revoke ? 'Award revoked' : 'Badge awarded', u)} />}
    {dialog?.mode === 'delete' && badge && <ConfirmDialog title={'Delete ' + badge.name + '?'} busy={busy} onCancel={close}
      onConfirm={() => mutate('DELETE', undefined, 'Badge deleted')}>
      <p>This removes the badge and its awards from every profile. To keep awards, hide the badge in Edit instead.</p>
      {error && <p role="alert">{error}</p>}
    </ConfirmDialog>}
  </section>;
}
