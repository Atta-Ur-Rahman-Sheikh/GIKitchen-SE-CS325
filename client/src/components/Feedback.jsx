import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Modal } from './ui.jsx';
import { useStore } from '../state/store.jsx';
import { api } from '../lib/api.js';

const KINDS = [
  { id: 'bug', label: 'Something is broken', sprite: 'tomato', hint: 'What did you do, and what went wrong?' },
  { id: 'idea', label: 'I have an idea', sprite: 'sparkle', hint: 'What would make GIKitchen better for you?' },
  { id: 'other', label: 'Something else', sprite: 'tea', hint: 'Tell us anything.' },
];

/** Opens the feedback form from anywhere: openFeedback({ kind, text }). */
export const openFeedback = (detail = {}) => window.dispatchEvent(new CustomEvent('gk:feedback', { detail }));

/** A button that opens the feedback form. */
export function FeedbackButton({ className = 'btn sm white', label = 'Report a bug or idea', kind }) {
  return (
    <button type="button" className={className} onClick={() => openFeedback({ kind })}>
      <Sprite name="hand" size={16} /> {label}
    </button>
  );
}

/** Mounted once in the app; shows the form when something asks for it. */
export function FeedbackHost() {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    const on = (e) => setOpen(e.detail || {});
    window.addEventListener('gk:feedback', on);
    return () => window.removeEventListener('gk:feedback', on);
  }, []);
  return open ? <FeedbackForm initial={open} onClose={() => setOpen(null)} /> : null;
}

function FeedbackForm({ initial, onClose }) {
  const { me } = useStore();
  const { pathname, search } = useLocation();
  const [kind, setKind] = useState(initial.kind || '');
  const [text, setText] = useState(initial.text || '');
  const [contact, setContact] = useState('');
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const k = KINDS.find((x) => x.id === kind);

  const send = async (e) => {
    e.preventDefault();
    const fe = {};
    if (!kind) fe.kind = 'Pick one above.';
    if (text.trim().length < 5) fe.text = 'Tell us a little more.';
    setErr(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await api('/feedback', {
        method: 'POST',
        body: { kind, text: text.trim(), page: `${pathname}${search}`.slice(0, 200), contact: contact.trim() || undefined, device: navigator.userAgent.slice(0, 300) },
      });
      setSent(true);
    } catch (ex) {
      setErr({ msg: ex.message, ...(ex.fields || {}) });
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Modal label="Thanks" onClose={onClose}>
        <div style={{ textAlign: 'center' }}>
          <Sprite name="heart" size={56} className="float" />
          <h2>Thank you!</h2>
          <p className="muted">The GIKitchen team reads every note. {kind === 'bug' ? "We'll fix it as soon as we can." : 'Good ideas make it in.'}</p>
          <button type="button" className="btn" onClick={onClose}>Back to cooking</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal label="Send feedback" onClose={onClose}>
      <h2>Help us improve GIKitchen</h2>
      <p className="small muted" style={{ marginTop: -6 }}>Goes straight to the people who run the site.</p>
      {err.msg && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {err.msg}</div>}
      <form onSubmit={send} noValidate>
        <div className="feedback-kinds" role="radiogroup" aria-label="What kind of note">
          {KINDS.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={kind === x.id} className={`feedback-kind ${kind === x.id ? 'on' : ''}`}
              onClick={() => { setKind(x.id); setErr((p) => ({ ...p, kind: undefined })); }}>
              <Sprite name={x.sprite} size={28} /><span>{x.label}</span>
            </button>
          ))}
        </div>
        {err.kind && <span className="field-error"><Sprite name="tomato" size={14} /> {err.kind}</span>}
        <label className="field" style={{ marginTop: 12 }}><span className="field-head">Your message <small className="count">{text.length}/1000</small></span>
          <textarea value={text} maxLength={1000} rows={5} onChange={(e) => { setText(e.target.value); setErr((p) => ({ ...p, text: undefined })); }}
            placeholder={k?.hint || 'Pick one above, then write here.'} className={err.text ? 'invalid' : undefined} />
          {err.text && <span className="field-error"><Sprite name="tomato" size={14} /> {err.text}</span>}
        </label>
        <label className="field"><span>How can we reach you? <small className="muted">(optional)</small></span>
          <input type="text" maxLength={100} value={contact} onChange={(e) => setContact(e.target.value)}
            placeholder={me ? `We'll know it's @${me.handle}. Add a number if you like.` : 'Email or phone, if you want a reply'} />
        </label>
        <p className="small muted" style={{ marginTop: -4 }}>We also save which page you were on and your browser, to help find bugs.</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn white" onClick={onClose}>Cancel</button>
          <button className="btn red" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
        </div>
      </form>
    </Modal>
  );
}
