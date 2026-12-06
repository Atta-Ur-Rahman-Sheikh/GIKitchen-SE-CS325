import { useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Sprite from './pixel/Sprite.jsx';
import { Toast } from './components/ui.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { useStore } from './state/store.jsx';
import Home from './pages/Home.jsx';
import Pantry from './pages/Pantry.jsx';
import Explore from './pages/Explore.jsx';
import RecipePage from './pages/RecipePage.jsx';
import AddRecipe from './pages/AddRecipe.jsx';
import Guide from './pages/Guide.jsx';
import Profile from './pages/Profile.jsx';
import Moderate from './pages/Moderate.jsx';
import Admin from './pages/Admin.jsx';
import UserPage from './pages/UserPage.jsx';
import Login from './pages/Login.jsx';

const NAV = [
  { to: '/', label: 'Home', sprite: 'ricecooker', end: true },
  { to: '/pantry', label: 'Cook', sprite: 'pot' },
  { to: '/explore', label: 'Explore', sprite: 'star' },
  { to: '/add', label: 'Share', sprite: 'sparkle' },
  { to: '/guide', label: 'Shops', sprite: 'shop' },
];

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

const TITLES = [
  [/^\/$/, ''], [/^\/pantry/, 'What can I cook?'], [/^\/explore/, 'Explore recipes'], [/^\/add/, 'Share a recipe'],
  [/^\/recipe\/[^/]+\/edit/, 'Edit recipe'], [/^\/guide/, 'Campus shops'], [/^\/me/, 'My kitchen'], [/^\/login/, 'Log in'],
  [/^\/admin|^\/moderate/, 'Admin'], [/^\/u\//, 'Profile'],
];

/** Tab titles, so history and shared tabs say where you are. Recipe pages use the recipe's name. */
function PageTitle() {
  const { pathname } = useLocation();
  const { allRecipes } = useStore();
  useEffect(() => {
    const recipe = pathname.match(/^\/recipe\/([^/]+)$/)?.[1];
    const name = recipe ? allRecipes.find((r) => r.id === decodeURIComponent(recipe))?.title : TITLES.find(([re]) => re.test(pathname))?.[1];
    document.title = name ? `${name} · GIKitchen` : 'GIKitchen: hostel cooking at GIKI';
  }, [pathname, allRecipes]);
  return null;
}

// A fresh form for each recipe being edited.
function EditRecipe() {
  const { id } = useParams();
  return <AddRecipe key={id} />;
}

function Footer() {
  const { isMod, queue, reports } = useStore();
  const waiting = queue.length + reports.filter((r) => r.status === 'open').length;
  const links = [
    { to: '/add', label: 'Share a recipe', sprite: 'sparkle' },
    { to: '/guide', label: 'Campus shops', sprite: 'shop' },
    { to: '/explore', label: 'Explore recipes', sprite: 'star' },
  ];
  return (
    <footer className="foot">
      <div className="container foot-inner">
        <Link to="/" className="foot-mark" aria-label="GIKitchen home"><Sprite name="logo" size={34} /></Link>
        <nav className="foot-links" aria-label="Footer">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="foot-link">
              <Sprite name={l.sprite} size={18} /> {l.label}
              {l.count > 0 && <span className="count" aria-label={`${l.count} waiting`}>{l.count}</span>}
            </Link>
          ))}
        </nav>
        <p className="foot-note small muted">Made at GIKI for hostel kitchens. Prices are checked by students, so they can be a little off.</p>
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

export default function App() {
  const { pathname } = useLocation();
  const { status, loadError, refresh, me, isMod, queue, reports } = useStore();
  if (status !== 'ready') return <Splash error={status === 'error' ? loadError : ''} onRetry={() => refresh({ initial: true })} />;
  const waiting = queue.length + reports.filter((r) => r.status === 'open').length;
  const nav = [
    ...NAV,
    ...(isMod ? [{ to: '/admin', label: 'Admin', sprite: 'flame', count: waiting }] : []),
    me ? { to: '/me', label: 'Me', sprite: 'chefhat' } : { to: '/login', label: 'Log in', sprite: 'chefhat' },
  ];
  return (
    <>
      <ScrollTop />
      <PageTitle />
      <header className="topbar">
        <div className="container">
          <Link to="/" className="brand" aria-label="GIKitchen home">
            <span className="brand-mark"><Sprite name="logo" size={40} /></span>
            <span className="brand-word">
              <span className="brand-gi">GI</span>
              <span className="brand-kitchen">Kitchen</span>
            </span>
          </Link>
          <nav className="nav" aria-label="Main">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}>
                <Sprite name={n.sprite} size={22} />
                <span>{n.label}</span>
                {n.count > 0 && <span className="nav-count" aria-label={`${n.count} waiting`}>{n.count}</span>}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <div className="container">
          <ErrorBoundary resetKey={pathname}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/pantry" element={<Pantry />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/recipe/:id" element={<RecipePage />} />
            <Route path="/recipe/:id/edit" element={<EditRecipe />} />
            <Route path="/add" element={<AddRecipe />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/me" element={<Profile />} />
            <Route path="/moderate" element={<Moderate />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/u/:handle" element={<UserPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="*" element={
              <div className="empty pixel">
                <Sprite name="pot" size={80} />
                <h2>Page not found</h2>
                <Link className="btn" to="/">Back to the kitchen</Link>
              </div>
            } />
          </Routes>
          </ErrorBoundary>
        </div>
      </main>
      <Footer />
      <Toast />
    </>
  );
}
