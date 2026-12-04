import { useEffect } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import Sprite from './pixel/Sprite.jsx';
import { Toast } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Pantry from './pages/Pantry.jsx';
import Explore from './pages/Explore.jsx';
import RecipePage from './pages/RecipePage.jsx';
import AddRecipe from './pages/AddRecipe.jsx';
import Guide from './pages/Guide.jsx';
import Profile from './pages/Profile.jsx';
import Moderate from './pages/Moderate.jsx';

const NAV = [
  { to: '/', label: 'Home', short: 'Home', sprite: 'ricecooker', end: true },
  { to: '/pantry', label: 'What can I cook?', short: 'Pantry', sprite: 'pot' },
  { to: '/explore', label: 'Explore', short: 'Explore', sprite: 'star' },
  { to: '/add', label: 'Share recipe', short: 'Share', sprite: 'sparkle' },
  { to: '/guide', label: 'Campus guide', short: 'Shops', sprite: 'shop' },
  { to: '/me', label: 'Me', short: 'Me', sprite: 'chefhat' },
];

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <header className="topbar">
        <div className="container">
          <Link to="/" className="brand" aria-label="GIKitchen home">
            <Sprite name="ricecooker" size={38} />
            <span><span className="gi">GI</span>Kitchen</span>
          </Link>
          <nav className="nav" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}>
                <Sprite name={n.sprite} size={22} />
                <span className="label-long">{n.label}</span>
                <span className="label-short">{n.short}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main>
        <div className="container">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/pantry" element={<Pantry />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/recipe/:id" element={<RecipePage />} />
            <Route path="/add" element={<AddRecipe />} />
            <Route path="/guide" element={<Guide />} />
            <Route path="/me" element={<Profile />} />
            <Route path="/moderate" element={<Moderate />} />
            <Route path="*" element={
              <div className="empty pixel">
                <Sprite name="pot" size={80} />
                <h2>Nothing cooking here</h2>
                <Link className="btn" to="/">Back to the kitchen</Link>
              </div>
            } />
          </Routes>
        </div>
      </main>
      <footer className="foot">
        <div className="container row between">
          <span className="row" style={{ gap: 8 }}><Sprite name="ricecooker" size={24} /> <b className="px">GIKitchen</b> · made with chai by Group 11, CS325</span>
          <span className="muted small">Prototype with sample data. Prices and shops are placeholders. <Link to="/moderate">Moderator view</Link></span>
        </div>
      </footer>
      <Toast />
    </>
  );
}
