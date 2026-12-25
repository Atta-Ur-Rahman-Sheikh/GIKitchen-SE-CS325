import { lazy, Suspense, useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Sprite from './pixel/Sprite.jsx';
import { Toast } from './components/ui.jsx';
import { FeedbackButton, FeedbackHost } from './components/Feedback.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { useStore } from './state/store.jsx';
import { useInbox } from './components/Notifications.jsx';
import Home from './pages/Home.jsx';

// Fetch the requested page in parallel with the initial API call. Other pages stay lazy.
const initialPath = window.location.hash.slice(1).split('?')[0];
function page(pattern, load) {
  if (pattern.test(initialPath)) load().catch(() => {}); // React retries and handles failures via ErrorBoundary.
  return lazy(load);
}

const Pantry = page(/^\/pantry$/, () => import('./pages/Pantry.jsx'));
const Explore = page(/^\/explore$/, () => import('./pages/Explore.jsx'));
const RecipePage = page(/^\/recipe\/[^/]+$/, () => import('./pages/RecipePage.jsx'));
const AddRecipe = page(/^\/(add|recipe\/[^/]+\/edit)$/, () => import('./pages/AddRecipe.jsx'));
const Guide = page(/^\/guide$/, () => import('./pages/Guide.jsx'));
const Profile = page(/^\/me$/, () => import('./pages/Profile.jsx'));
const Moderate = page(/^\/moderate$/, () => import('./pages/Moderate.jsx'));
const Admin = page(/^\/admin$/, () => import('./pages/Admin.jsx'));
const UserPage = page(/^\/u\//, () => import('./pages/UserPage.jsx'));
const Login = page(/^\/login$/, () => import('./pages/Login.jsx'));

const NAV = [
  { to: '/', label: 'Home', sprite: 'ricecooker', end: true },
  { to: '/pantry', label: 'Cook', sprite: 'pot' },
  { to: '/explore', label: 'Explore', sprite: 'search' },
  { to: '/add', label: 'Share', sprite: 'sparkle' },
  { to: '/guide', label: 'Shops', sprite: 'shop' },
];

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (!new URLSearchParams(window.location.hash.split('?')[1]).has('activity')) window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const TITLES = [
  [/^\/$/, ''], [/^\/pantry/, 'What can I cook?'], [/^\/explore/, 'Explore recipes'], [/^\/add/, 'Share a recipe'],
  [/^\/recipe\/[^/]+\/edit/, 'Edit recipe'], [/^\/guide/, 'Campus shops'], [/^\/me/, 'My kitchen'], [/^\/login/, 'Log in'],
  [/^\/admin|^\/moderate/, 'Admin'], [/^\/u\//, 'Profile'],
];

/** Tab titles, so history and shared tabs say where you are. Recipe pages use the recipe's name. */
function PageTitle({ unread }) {
  const { pathname } = useLocation();
  const { allRecipes } = useStore();
  useEffect(() => {
    let recipe = pathname.match(/^\/recipe\/([^/]+)$/)?.[1];
    if (recipe) {
      try { recipe = decodeURIComponent(recipe); } catch { recipe = ''; }
    }
    const name = recipe ? allRecipes.find((r) => r.id === recipe)?.title : TITLES.find(([re]) => re.test(pathname))?.[1];
    document.title = (unread ? '(' + unread + ') ' : '') + (name ? `${name} · GIKitchen` : 'GIKitchen: hostel cooking at GIKI');
  }, [pathname, allRecipes, unread]);
  return null;
}

// A fresh form for each recipe being edited.
function EditRecipe() {
  const { id } = useParams();
  return <AddRecipe key={id} />;
}

function Footer() {
  return (
    <footer className="foot">
      <div className="container foot-inner">
        <Link to="/" className="foot-mark" aria-label="GIKitchen home"><Sprite name="logo" size={34} /></Link>
        <nav className="foot-links" aria-label="Footer">
          <Link to="/add" className="foot-link">Share a recipe</Link>
          <Link to="/explore" className="foot-link">Explore recipes</Link>
        </nav>
        <FeedbackButton className="foot-link foot-feedback" />
      </div>
    </footer>
  );
}

function Splash({ error, onRetry }) {
  return (
    <div className="splash" role={error ? 'alert' : 'status'}>
      <div className="pixel panel splash-card">
        <Sprite name={error ? 'pot' : 'kettle'} size={84} className={error ? '' : 'bob'} />
        {error ? (
          <>
            <h1>Kitchen's closed for a sec</h1>
            <p className="muted">{error}</p>
            <button type="button" className="btn red" onClick={onRetry}>Try again</button>
          </>
        ) : <p className="px splash-text">Warming up the kettle…</p>}
      </div>
    </div>
  );
}

function repeatTab(event) {
  if (event.currentTarget.getAttribute('aria-current') !== 'page' ||
      !window.matchMedia('(max-width: 760px)').matches ||
      event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

export default function App() {
  const { pathname } = useLocation();
  const { status, loadError, refresh, me, isMod, queue, reports, openFeedback, catalog } = useStore();
  const inbox = useInbox(me?.id);
  if (status !== 'ready') return <Splash error={status === 'error' ? loadError : ''} onRetry={() => refresh({ initial: true })} />;
  const waiting = queue.length + reports.filter((r) => r.status === 'open').length + openFeedback
    + (catalog?.ingredients?.filter((i) => i.status === 'new').length || 0);
  const nav = [
    ...NAV,
    ...(isMod ? [{ to: '/admin', label: 'Admin', sprite: 'shield', count: waiting }] : []),
    me ? { to: '/me', label: 'Me', sprite: 'chefhat', count: inbox.unread } : { to: '/login', label: 'Log in', sprite: 'key' },
  ];
  return (
    <>
      <ScrollTop />
      <PageTitle unread={inbox.unread} />
      <header className="topbar">
        <div className="container">
          <Link to="/" className="brand" aria-label="GIKitchen home">
            <span className="brand-mark"><Sprite name="logo" size={40} /></span>
            <span className="brand-word">
              <span className="brand-gi">GI</span>
              <span className="brand-kitchen">Kitchen</span>
            </span>
          </Link>
          {isMod && <NavLink onClick={repeatTab} className="phone-admin" to="/admin">
            <Sprite name="shield" size={22} /> Admin
            {waiting > 0 && <span aria-label={`${waiting} waiting`}>{waiting > 99 ? '99+' : waiting}</span>}
          </NavLink>}
          <nav className="nav" aria-label="Main">
            {nav.map((n) => (
              <NavLink onClick={repeatTab} key={n.to} to={n.to} end={n.end} className={n.to === '/admin' ? 'desktop-admin' : undefined}>
                <Sprite name={n.sprite} size={22} />
                <span>{n.label}</span>
                {n.count > 0 && <span className="nav-count" aria-label={`${n.count} ${n.to === '/me' ? 'unread notifications' : 'waiting'}`}>{n.count}</span>}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <div className="container">
          <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<p className="empty pixel px" role="status">Loading page…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/pantry" element={<Pantry />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/recipe/:id" element={<RecipePage />} />
            <Route path="/recipe/:id/edit" element={<EditRecipe />} />
            <Route path="/add" element={<AddRecipe key={me?.id} />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/me" element={<Profile inbox={inbox} />} />
            <Route path="/moderate" element={<Moderate />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/u/:handle" element={<UserPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="*" element={
              <div className="empty pixel">
                <Sprite name="search" size={80} />
                <h2>Page not found</h2>
                <Link className="btn" to="/">Back to the kitchen</Link>
              </div>
            } />
          </Routes>
          </Suspense>
          </ErrorBoundary>
        </div>
      </main>
      <Footer />
      <Toast />
      <FeedbackHost />
    </>
  );
}
