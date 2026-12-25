import { discussionLink } from './PostLike.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Modal } from './ui.jsx';
import { useStore } from '../state/store.jsx';
import { api } from '../lib/api.js';
import DeviceAlerts from './DeviceAlerts.jsx';
import { setUnread, enabledFor } from '../lib/push.js';

const verbs = { replies: 'replied to your review on', answers: 'answered your question on', reviews: 'reviewed', questions: 'asked a question on' };
const keyOf = (item) => item.kind + item.id;
const likeTargets = { questionLikes: 'questions', reviewLikes: 'reviews' };
const types = {
  reviews: ['Review', 'star'], questions: ['Question', 'question'],
  answers: ['Answer', 'reply'], replies: ['Reply', 'reply'],
  badges: ['Badge', 'medal'], updates: ['Update', 'bell'],
  reviewLikes: ['Like', 'heart'], questionLikes: ['Like', 'heart'],
};
const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function presentation(item) {
  if (item.kind !== 'updates') return types[item.kind];
  if (item.recipe) return ['Recipe', 'pot'];
  if (item.text.startsWith('Ingredient ')) return ['Ingredient', 'tomato'];
  if (item.text.startsWith('Feedback ')) return ['Feedback', 'reply'];
  if (item.text.startsWith('Report ')) return ['Report', 'question'];
  return types.updates;
}

function summary(item) {
  if (item.kind === 'badges') return 'You received ' + item.title;
  if (item.kind === 'updates') return item.title;
  if (likeTargets[item.kind]) {
    const others = item.likes === 1 ? '' : item.likes === 2 ? ' and 1 other' : ' and ' + (item.likes - 1) + ' others';
    return item.name + others + ' liked your ' + (item.kind === 'reviewLikes' ? 'review' : 'question') + ' on ' + item.title;
  }
  return item.name + ' ' + verbs[item.kind] + ' ' + item.title;
}

export function useInbox(userId) {
  const navigate = useNavigate();
  const [state, setState] = useState({});
  const [retry, setRetry] = useState(0);
  const seen = useRef(null);
  const revision = useRef(0);
  const { notify } = useStore();
  useEffect(() => {
    if (!userId) { seen.current = null; return; }
    let active = true;
    let loading = false;
    async function load() {
      if (document.hidden || loading) return;
      loading = true;
      const started = revision.current;
      try {
        const items = await api('/me/notifications');
        if (!active || started !== revision.current) return;
        const previous = seen.current;
        if (previous?.userId === userId) {
          const fresh = items.filter((row) => !row.read && (!previous.keys.has(keyOf(row)) ||
            (row.likes && row.notified_at > previous.keys.get(keyOf(row)))));
          if (fresh.length && !enabledFor(userId)) notify(<Link to="/me?inbox=1">{fresh.length === 1 ? summary(fresh[0]) : fresh.length + ' new notifications'} · View inbox</Link>, 'bell');
        }
        seen.current = { userId, keys: new Map(items.map((row) => [keyOf(row), row.notified_at])) };
        setState({ userId, items });
      } catch (err) {
        if (active && started === revision.current) setState((s) => ({ userId, items: s.userId === userId ? s.items : [], error: err.message }));
      } finally { loading = false; }
    }
    load();
    const timer = setInterval(load, enabledFor(userId) ? 90000 : 20000);
    document.addEventListener('visibilitychange', load);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', load); };
  }, [userId, retry, notify]);
  useEffect(() => {
    function onMessage(event) {
      if (event.data === 'open-inbox') navigate('/me?inbox=1');
      if (event.data === 'inbox-updated' || event.data === 'open-inbox') setRetry(n => n + 1);
    }
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, [navigate]);
  const items = state.userId === userId ? state.items || [] : [];
  const unread = items.filter(r => !r.read).length;
  useEffect(() => {
    if (userId && userId === state.userId && !state.error) void setUnread(unread);
  }, [userId, state, unread]);
  function applyRead(matches) {
    // Invalidate earlier polls and preserve arrivals during the write, even a new like on the same post.
    revision.current++;
    setState((s) => s.userId !== userId ? s : { ...s,
      items: s.items.map((r) => !r.read && matches(r) ? { ...r, read: true } : r),
    });
    setRetry((n) => n + 1);
  }
  async function markRead(item) {
    await api('/me/notifications/' + item.kind + '/' + item.id, { method: 'PUT' });
    applyRead((r) => keyOf(r) === keyOf(item) && r.notified_at === item.notified_at);
  }
  async function markAllRead() {
    const through = items[0]?.notified_at;
    if (!through) return;
    await api('/me/notifications/read-all', { method: 'PUT', body: { through } });
    applyRead((r) => r.notified_at <= through);
  }
  return { items, unread, loading: state.userId !== userId,
    error: state.userId === userId && state.error, reload: () => setRetry((n) => n + 1), markRead, markAllRead };
}

export default function Notifications({ inbox }) {
  const [params, setParams] = useSearchParams();
  function toggle(open) {
    const next = new URLSearchParams(params);
    if (open) next.set('inbox', '1');
    else next.delete('inbox');
    setParams(next, { replace: true });
  }
  return <>
    <button className="btn sm white inbox-trigger" onClick={() => toggle(true)} aria-haspopup="dialog"
      aria-label={inbox.unread ? `Notifications, ${inbox.unread} unread` : 'Notifications'}>
      <span>Notifications</span><Sprite name="bell" size={24} />
      {inbox.unread > 0 && <b className="tag butter">{inbox.unread > 99 ? '99+' : inbox.unread}<span> new</span></b>}
    </button>
    {params.has('inbox') && <InboxPanel inbox={inbox} onClose={() => toggle(false)} />}
  </>;
}

function InboxPanel({ inbox, onClose }) {
  const navigate = useNavigate();
  const { refresh } = useStore();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const list = useRef(null);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    inbox.reload();
    return () => { active.current = false; };
  }, []);
  useEffect(() => { list.current.scrollTop = 0; }, [unreadOnly]);
  useEffect(() => { if (error || inbox.error) list.current.scrollTop = 0; }, [error, inbox.error]);
  const visible = unreadOnly ? inbox.items.filter((item) => !item.read) : inbox.items;
  async function run(key, action) {
    if (busy) return;
    setBusy(key);
    setError('');
    try { await action(); }
    catch (err) { setError(err.message); }
    finally { setBusy(''); }
  }
  function view(item) {
    run(keyOf(item), async () => {
      if (!item.read) await inbox.markRead(item);
      if (!active.current) return;
      if (item.kind === 'badges') {
        navigate('/me?tab=badges', { replace: true });
      } else if (item.recipe) {
        await refresh();
        if (!active.current) return;
        navigate(item.kind === 'updates' ? '/recipe/' + encodeURIComponent(item.recipe)
          : discussionLink(item.recipe, likeTargets[item.kind] || item.kind, item.id));
      }
    });
  }
  return <Modal label="Notifications" onClose={onClose}>
    <h2 className="inbox-head"><Sprite name="bell" size={28} />Notifications</h2>
    <div className="tabs inbox-filters" aria-label="Filter notifications" role="group">
      <button className={!unreadOnly ? 'on' : ''} aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All</button>
      <button className={unreadOnly ? 'on' : ''} aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>
        Unread{inbox.unread > 0 && ` (${inbox.unread})`}
      </button>
    </div>
    <div className="inbox-list" ref={list} aria-busy={inbox.loading || !!busy}>
      <DeviceAlerts unread={inbox.unread} />
      {(error || inbox.error) && <div className="inbox-error" role="alert">
        {error || inbox.error}
        {inbox.error && <button className="btn sm white" onClick={() => { setError(''); inbox.reload(); }}>Retry</button>}
      </div>}
      {inbox.loading && <p role="status">Loading notifications…</p>}
      {!inbox.loading && !inbox.error && !visible.length && <div className="inbox-empty" role="status">
        <Sprite name={unreadOnly ? 'chefhat' : 'bell'} size={44} />
        <strong>{unreadOnly ? "You're all caught up!" : 'Your inbox is empty.'}</strong>
        {unreadOnly && inbox.items.length > 0 && <button className="btn sm white" onClick={() => setUnreadOnly(false)}>View all</button>}
      </div>}
      {visible.map((item) => <InboxItem key={keyOf(item)} item={item} busy={busy} view={view} />)}
    </div>
    {inbox.items.length > 0 && (!unreadOnly || inbox.unread > 0) && <div className="inbox-actions">
      {inbox.unread > 0 ? (
        <button type="button" className="btn sm white" disabled={!!busy} onClick={() => run('all', inbox.markAllRead)}>
          {busy === 'all' ? 'Marking as read…' : 'Mark all as read'}
        </button>
      ) : <span role="status" className="small muted">All caught up!</span>}
    </div>}
  </Modal>;
}

function InboxItem({ item, busy, view }) {
  const [label, icon] = presentation(item);
  // Older update records use a literal question mark before the moderator's note.
  const detail = item.kind === 'updates' ? item.text.replace(/^(Feedback|Recipe) (\w+) \? /, '$1 $2. ') : item.text;
  const when = new Date(item.notified_at);
  const today = when.toDateString() === new Date().toDateString();
  const passive = item.read && !item.recipe && item.kind !== 'badges';
  const Row = passive ? 'div' : 'button';
  return <Row className="inbox-item" data-unread={!item.read} data-kind={item.kind}
    {...(!passive && { disabled: !!busy, onClick: () => view(item) })}>
    <span className="inbox-icon"><Sprite name={icon} size={24} /></span>
    <span className="inbox-copy">
      <span className="inbox-meta">
        <span>{label}</span>
        {!item.read && <span className="inbox-dot" role="img" aria-label="Unread" />}
        <time dateTime={item.notified_at} title={when.toLocaleString()}>{(today ? time : date).format(when)}</time>
      </span>
      <span className="inbox-summary">{summary(item)}</span>
      {detail && <small>{detail}</small>}
    </span>
  </Row>;
}
