import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { useStore } from '../state/store.jsx';
import { HOSTELS } from '../data/meta.js';

const GIKI = /^[^\s@]+@giki\.edu\.pk$/i;

function validate(mode, f) {
  const e = {};
  if (mode === 'signup' && f.name.trim().length < 2) e.name = 'Enter your name.';
  if (!f.email.trim()) e.email = 'Enter your email.';
  else if (mode === 'signup' && !GIKI.test(f.email.trim())) e.email = 'Use your GIKI email (ending in @giki.edu.pk).';
  if (!f.password) e.password = 'Enter your password.';
  else if (mode === 'signup' && f.password.length < 8) e.password = 'Use at least 8 characters.';
  if (mode === 'signup' && !f.hostel) e.hostel = 'Pick your hostel.';
  if (mode === 'signup' && f.confirm !== f.password) e.confirm = "Passwords don't match.";
  return e;
}

function Err({ msg, id }) {
  return msg ? <span className="field-error" id={id}><Sprite name="tomato" size={14} /> {msg}</span> : null;
}

export default function Login() {
  const { me, login, signup, notify } = useStore();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get('next')?.startsWith('/') ? params.get('next') : '/';
  const [mode, setMode] = useState(params.get('mode') === 'signup' ? 'signup' : 'login');
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '', hostel: '' });
  const [tried, setTried] = useState(false);
  const [serverErr, setServerErr] = useState({ msg: '', fields: {} });
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const firstRef = useRef(null);

  useEffect(() => { if (me) navigate(next, { replace: true }); }, [me, next, navigate]);
  useEffect(() => { firstRef.current?.focus(); }, [mode]);

  const set = (k) => (e) => { setF((p) => ({ ...p, [k]: e.target.value })); setServerErr((s) => ({ ...s, fields: { ...s.fields, [k]: undefined } })); };
  const errors = tried ? { ...validate(mode, f), ...Object.fromEntries(Object.entries(serverErr.fields).filter(([, v]) => v)) } : {};

  const switchMode = (m) => { setMode(m); setTried(false); setServerErr({ msg: '', fields: {} }); };

  const submit = async (e) => {
    e.preventDefault();
    setTried(true);
    setServerErr({ msg: '', fields: {} });
    if (Object.keys(validate(mode, f)).length) return;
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
    value: f[k], onChange: set(k), className: errors[k] ? 'invalid' : undefined,
    'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `e-${k}` : undefined,
  });

  return (
    <div className="auth-wrap">
      <section className="pixel panel auth-card">
        <div className="auth-head">
          <Sprite name="logo" size={64} className="float" />
          <h1>{mode === 'login' ? 'Welcome back' : 'Join GIKitchen'}</h1>
        </div>

        <div className="auth-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'on' : ''} onClick={() => switchMode('login')}>Log in</button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'on' : ''} onClick={() => switchMode('signup')}>Sign up</button>
        </div>

        {serverErr.msg && <div className="auth-error" role="alert"><Sprite name="tomato" size={20} /> {serverErr.msg}</div>}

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
            <button type="button" className="text-btn small" onClick={() => setShowPw((v) => !v)}>{showPw ? 'Hide' : 'Show'}</button></span>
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
          {mode === 'login' && <p className="hint" style={{ marginTop: -4 }}>Forgot your password? Ask a GIKitchen moderator to reset it for you.</p>}
          <button className="btn red auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
          </button>
        </form>

        <p className="small muted auth-foot">
          {mode === 'login'
            ? <>New here? <button type="button" className="btn sm white" onClick={() => switchMode('signup')}>Create an account</button></>
            : <>Already have an account? <button type="button" className="btn sm white" onClick={() => switchMode('login')}>Log in</button></>}
        </p>
      </section>
      <p className="small muted" style={{ textAlign: 'center' }}>Just browsing? <Link to="/explore" className="btn sm white" style={{ marginLeft: 6 }}>Explore recipes</Link></p>
    </div>
  );
}
