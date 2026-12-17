import { discussionLink } from './PostLike.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Modal } from './ui.jsx';
import { useStore } from '../state/store.jsx';
import { api } from '../lib/api.js';

const verbs = { replies: 'replied to your review on', answers: 'answered your question on', reviews: 'reviewed', questions: 'asked a question on' };
const keyOf = (item) => item.kind + item.id;
const likeTargets = { questionLikes: 'questions', reviewLikes: 'reviews' };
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
  const [state, setState] = useState({});
  const [retry, setRetry] = useState(0);
  const seen = useRef(null);
  const { notify } = useStore();
  useEffect(() => {
    if (!userId) { seen.current = null; return; }
    let active = true;
    let loading = false;
    async function load() {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const items = await api('/me/notifications');
        if (!active) return;
        const previous = seen.current;
        if (previous?.userId === userId) {
          const fresh = items.filter((row) => !row.read && (!previous.keys.has(keyOf(row)) ||
            (row.likes && row.notified_at > previous.keys.get(keyOf(row)))));
          if (fresh.length) notify(<Link to="/me?inbox=1">{fresh.length === 1 ? summary(fresh[0]) : fresh.length + ' new notifications'} · View inbox</Link>, 'bell');
        }
        seen.current = { userId, keys: new Map(items.map((row) => [keyOf(row), row.notified_at])) };
        setState({ userId, items });
      } catch (err) {
        if (active) setState((s) => ({ userId, items: s.userId === userId ? s.items : [], error: err.message }));
      } finally { loading = false; }
    }
    load();
    const timer = setInterval(load, 20000);
    document.addEventListener('visibilitychange', load);
    return () => { active = false; clearInterval(timer); document.removeEventListener('visibilitychange', load); };
  }, [userId, retry, notify]);
  const items = state.userId === userId ? state.items || [] : [];
  async function markRead(item) {
    await api('/me/notifications/' + item.kind + '/' + item.id, { method: 'PUT' });
    setState((s) => s.userId !== userId ? s : { ...s, items: s.items.map((r) => keyOf(r) === keyOf(item) ? { ...r, read: true } : r) });
    setRetry((n) => n + 1);
  }
  return { items, unread: items.filter((r) => !r.read).length, loading: state.userId !== userId,
    error: state.userId === userId && state.error, reload: () => setRetry((n) => n + 1), markRead };
}

export default function Notifications({ inbox }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const visible = unreadOnly ? inbox.items.filter((item) => !item.read) : inbox.items;
  function toggle(open) {
    const next = new URLSearchParams(params);
    if (open) { setUnreadOnly(false); setError(''); next.set('inbox', '1'); inbox.reload(); }
    else next.delete('inbox');
    setParams(next, { replace: true });
  }
  async function view(item) {
    setBusy(true); setError('');
    try {
      if (!item.read) await inbox.markRead(item);
      if (item.kind === 'badges') {
        navigate('/me?tab=badges', { replace: true });
      } else if (item.recipe) {
        await refresh();
        navigate(item.kind === 'updates' ? '/recipe/' + encodeURIComponent(item.recipe)
          : discussionLink(item.recipe, likeTargets[item.kind] || item.kind, item.id));
      }
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <>
    <button className="btn sm white inbox-trigger" onClick={() => toggle(true)}
      aria-label={inbox.unread ? `Notifications, ${inbox.unread} unread` : 'Notifications'}>
      <span>Notifications</span><Sprite name="bell" size={24} />
      {inbox.unread > 0 && <b className="tag butter">{inbox.unread > 99 ? '99+' : inbox.unread}<span> new</span></b>}
    </button>
    {params.has('inbox') && <Modal label="Notifications" onClose={() => toggle(false)}>
      <header className="inbox-head"><h2>Notifications</h2>
        <div className="inbox-filters" aria-label="Filter notifications" role="group">
          <button aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All</button>
          <button aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Unread ({inbox.unread})</button>
        </div>
      </header>
      {(error || inbox.error) && <p role="alert">{error || inbox.error} <button className="btn sm" onClick={() => { setError(''); inbox.reload(); }}>Retry</button></p>}
      <div className="inbox-list" aria-busy={inbox.loading || busy}>
        {inbox.loading && <p role="status">Loading notifications…</p>}
        {!inbox.loading && !inbox.error && !visible.length && <p className="inbox-empty"><Sprite name="bell" size={38} />{unreadOnly ? "You're all caught up." : 'Your inbox is empty.'}</p>}
        {visible.map((item) => <button key={keyOf(item)} className="inbox-item" data-unread={!item.read} disabled={busy || (item.read && !item.recipe && item.kind !== 'badges')} onClick={() => view(item)}>
          <Sprite name={({ reviews: 'star', questions: 'question', answers: 'reply', replies: 'reply', badges: 'medal', updates: 'bell', reviewLikes: 'heart', questionLikes: 'heart' })[item.kind]} size={28} />
          <span className="inbox-copy">
            <span className="inbox-meta">{({ reviews: 'Review', questions: 'Question', answers: 'Reply', replies: 'Reply', badges: 'Badge', updates: 'Update', reviewLikes: 'Like', questionLikes: 'Like' })[item.kind]}
              {!item.read && <b>New</b>}
              <time dateTime={item.notified_at}>{new Date(item.notified_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</time>
            </span>
            <strong>{summary(item)}</strong>
            {item.text && <small>{item.text}</small>}
          </span>
        </button>)}
      </div>
    </Modal>}
  </>;
}
