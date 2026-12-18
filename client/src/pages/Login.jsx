import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { useStore } from '../state/store.jsx';
import { HOSTELS } from '../data/meta.js';

import { studentEmailPattern, studentEmailHint } from '../lib/studentEmail.js';

function validate(mode, f) {
  const e = {};
  if (mode === 'signup' && f.name.trim().length < 2) e.name = 'Enter your name.';
  if (mode === 'signup' && f.name.trim().length > 40) e.name = 'Use 40 characters or fewer.';
  if (!f.email.trim()) e.email = 'Enter your email.';
  else if (mode === 'signup' && !studentEmailPattern.test(f.email.trim())) e.email = studentEmailHint;
  else if (mode === 'login' && !/^[^\s@]+@giki\.edu\.pk$/i.test(f.email.trim())) e.email = 'Use your @giki.edu.pk email.';
  if (!f.password) e.password = 'Enter your password.';
  else if (mode === 'signup' && f.password.length < 8) e.password = 'Use at least 8 characters.';
  if (mode === 'signup' && f.password.length > 100) e.password = 'Use 100 characters or fewer.';
  if (mode === 'signup' && !f.hostel) e.hostel = 'Pick your hostel.';
  if (mode === 'signup' && f.confirm !== f.password) e.confirm = "Passwords don't match.";
  return e;
}

function Err({ msg, id }) {
  return msg ? <span className="field-error" id={id}>{msg}</span> : null;
}

export default function Login() {
  const { me, login, signup, notify } = useStore();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const next = params.get('next')?.startsWith('/') ? params.get('next') : '/';
  const mode = params.get('mode') === 'signup' ? 'signup' : 'login';
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '', hostel: '' });
  const [tried, setTried] = useState(false);
  const [serverErr, setServerErr] = useState({ msg: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const firstRef = useRef(null);

  useEffect(() => { if (me) navigate(next, { replace: true }); }, [me, next, navigate]);
  const alertRef = useRef(null);
  useEffect(() => {
    setTried(false);
    setServerErr({ msg: '', fields: {} });
    setShowPw(false);
    setF((p) => ({ ...p, password: '', confirm: '' }));
    if (window.matchMedia('(pointer: fine)').matches) firstRef.current?.focus();
    else window.scrollTo(0, 0);
  }, [mode]);
  useEffect(() => {
    if (serverErr.msg) alertRef.current?.scrollIntoView({ block: 'nearest' });
  }, [serverErr.msg]);

  const set = (k) => (e) => { const value = e.target.value; setF((p) => ({ ...p, [k]: value })); setServerErr((s) => ({ msg: '', fields: { ...s.fields, [k]: undefined } })); };
  const errors = tried ? { ...validate(mode, f), ...Object.fromEntries(Object.entries(serverErr.fields).filter(([, v]) => v)) } : {};

  const switchMode = (m) => {
    if (busy || m === mode) return;
    const query = new URLSearchParams(params);
    if (m === 'signup') query.set('mode', m);
    else query.delete('mode');
    setParams(query, { state });
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setTried(true);
    setServerErr({ msg: '', fields: {} });
    const issues = validate(mode, f);
    const invalid = ['name', 'email', 'hostel', 'password', 'confirm'].find((key) => issues[key]);
    if (invalid) {
      const input = e.currentTarget.elements.namedItem(invalid);
      input?.focus();
      requestAnimationFrame(() => input?.scrollIntoView({ block: 'center' }));
      return;
    }
    setBusy(true);
    try {
      const user = mode === 'login'
        ? await login(f.email.trim(), f.password)
        : await signup({ name: f.name.trim(), email: f.email.trim(), password: f.password, hostel: f.hostel });
      notify(mode === 'login' ? `Welcome back, ${user.name.split(' ')[0]}!` : 'Account created. Welcome to GIKitchen!', 'sparkle');
    } catch (err) {
      setServerErr({ msg: err.message, fields: err.fields || {} });
    } finally {
      setBusy(false);
    }
  };

  const field = (k) => ({
    name: k, disabled: busy, value: f[k], onChange: set(k), className: errors[k] ? 'invalid' : undefined,
    'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `e-${k}` : undefined,
  });

  return (
    <div className="auth-wrap">
      <section className="pixel panel auth-card">
        <div className="auth-head">
          <Sprite name="logo" size={64} className="float" />
          <h1>{mode === 'signup' ? 'Join GIKitchen' : state?.loginReason ? `Log in to ${state.loginReason}` : 'Log in'}</h1>
        </div>

        <div className="tabs auth-tabs" role="group" aria-label="Account access">
          <button type="button" disabled={busy} aria-pressed={mode === 'login'} className={mode === 'login' ? 'on' : ''} onClick={() => switchMode('login')}>Log in</button>
          <button type="button" disabled={busy} aria-pressed={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => switchMode('signup')}>Sign up</button>
        </div>

        {serverErr.msg && <div ref={alertRef} className="auth-error" role="alert"><Sprite name="warning" size={20} /> {serverErr.msg}</div>}

        <form onSubmit={submit} noValidate>
          {mode === 'signup' && (
            <label className="field"><span>Name</span>
              <input type="text" autoComplete="name" ref={firstRef} maxLength={40} placeholder="e.g. Ali Khan" {...field('name')} />
              <Err id="e-name" msg={errors.name} />
            </label>
          )}
          <label className="field"><span>GIKI email</span>
            <input type="email" autoComplete="email" ref={mode === 'login' ? firstRef : undefined} placeholder="u2025123@giki.edu.pk" {...field('email')} />
            <Err id="e-email" msg={errors.email} />
          </label>
          {mode === 'signup' && (
            <label className="field"><span>Hostel</span>
              <select {...field('hostel')}>
                <option value="">Choose…</option>
                {HOSTELS.map((h) => <option key={h}>{h}</option>)}
              </select>
              <Err id="e-hostel" msg={errors.hostel} />
            </label>
          )}
          <label className="field"><span className="field-head">Password
            <button type="button" className="text-btn small" disabled={busy} aria-pressed={showPw} onClick={() => setShowPw((v) => !v)}>{showPw ? 'Hide' : 'Show'}</button></span>
            <input type={showPw ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} {...field('password')} />
            <Err id="e-password" msg={errors.password} />
            {mode === 'signup' && !errors.password && <span className="hint">At least 8 characters.</span>}
          </label>
          {mode === 'signup' && (
            <label className="field"><span>Confirm password</span>
              <input type={showPw ? 'text' : 'password'} autoComplete="new-password" {...field('confirm')} />
              <Err id="e-confirm" msg={errors.confirm} />
            </label>
          )}
          {mode === 'login' && <p className="hint" style={{ marginTop: -4 }}>Forgot your password? Ask a GIKitchen admin to reset it.</p>}
          <button className="btn red auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>

        <p className="small muted auth-foot inline-cta">
          {mode === 'login'
            ? <>New here? <button type="button" className="btn sm white" disabled={busy} onClick={() => switchMode('signup')}>Create an account</button></>
            : <>Already have an account? <button type="button" className="btn sm white" disabled={busy} onClick={() => switchMode('login')}>Log in</button></>}
        </p>
      </section>
      <p className="small muted inline-cta" style={{ marginTop: 18 }}>Just browsing? <Link to="/explore" className="btn sm white">Explore recipes</Link></p>
    </div>
  );
}
