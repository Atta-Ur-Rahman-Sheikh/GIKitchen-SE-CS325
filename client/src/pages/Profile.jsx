import { useState } from 'react';
import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCE, BADGES, USERS } from '../data/meta.js';
import { ING } from '../data/ingredients.js';

const STATUS = {
  pending: { label: 'Waiting for review', cls: 'butter' },
  approved: { label: 'Published', cls: 'mint' },
  rejected: { label: 'Needs changes', cls: 'pink' },
};

export default function Profile() {
  const { recipes, favourites, submitted, pantry, appliances, badges, madeIt, reviews, reset, notify } = useStore();
  const [tab, setTab] = useState('favs');
  const me = USERS.me;
  const favs = recipes.filter((r) => favourites.includes(r.id));
  const cooked = recipes.filter((r) => madeIt.includes(r.id));
  const level = 1 + Math.floor((madeIt.length * 2 + reviews.filter((r) => r.user === 'me').length + submitted.length * 3) / 4);

  return (
    <>
      <section className="pixel panel row" style={{ gap: 20, padding: 24, background: 'var(--cream)' }}>
        <Avatar userId="me" size={96} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ marginBottom: 4 }}>@{me.handle}</h1>
          <p className="muted" style={{ margin: 0 }}>{me.hostel} · {me.bio}</p>
          <div className="row" style={{ marginTop: 10 }}>
            <span className="tag butter">Chef level {level}</span>
            <span className="tag mint">{madeIt.length} cooked</span>
            <span className="tag lilac">{submitted.length} shared</span>
            <span className="tag peach">{Object.values(badges).filter(Boolean).length}/{BADGES.length} badges</span>
          </div>
        </div>
        <Link to="/add" className="btn red"><Sprite name="sparkle" size={20} /> Share a recipe</Link>
      </section>

      <div className="two-col" style={{ marginTop: 26 }}>
        <div>
          <div className="tabs" role="tablist">
            {[['favs', `Favourites (${favs.length})`], ['mine', `My recipes (${submitted.length})`], ['cooked', `Cooked (${cooked.length})`]].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
          {tab === 'favs' && (favs.length ? <div className="grid">{favs.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
            : <div className="empty pixel"><Sprite name="heart" size={60} /><p>Tap the heart on any recipe to save it here.</p></div>)}
          {tab === 'cooked' && (cooked.length ? <div className="grid">{cooked.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
            : <div className="empty pixel"><Sprite name="chefhat" size={60} /><p>Post a review with "I made this!" ticked to build your cookbook.</p></div>)}
          {tab === 'mine' && (submitted.length ? (
            <div className="stack">
              {submitted.map((r) => (
                <div key={r.id} className="pixel panel row" style={{ gap: 14 }}>
                  <div style={{ background: r.colour, border: '3px solid var(--ink)', width: 70, height: 70, display: 'grid', placeItems: 'center' }}><Sprite name={r.sprite} size={50} /></div>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <b className="px" style={{ fontSize: '1.15rem' }}>{r.title}</b>
                    <div className="small muted">Submitted {r.created} · {r.ingredients.length} ingredients · {r.steps.length} steps</div>
                    {r.status === 'rejected' && r.reason && <div className="small" style={{ marginTop: 4 }}><b>Moderator:</b> {r.reason}</div>}
                  </div>
                  <span className={`tag ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                  {r.status === 'approved' && <Link className="btn sm white" to={`/recipe/${r.id}`}>View</Link>}
                </div>
              ))}
            </div>
          ) : <div className="empty pixel"><Sprite name="sparkle" size={60} /><p>You haven't shared a recipe yet.</p><Link className="btn" to="/add">Share your first</Link></div>)}
        </div>

        <aside className="stack">
          <section className="pixel panel">
            <h2><Sprite name="star" size={24} /> Badges</h2>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {BADGES.map((b) => (
                <div key={b.id} className={`badge ${badges[b.id] ? '' : 'locked'}`} title={b.desc}>
                  <Sprite name={b.sprite} size={36} />
                  <b className="small">{b.name}</b>
                </div>
              ))}
            </div>
            <p className="hint">Hover a badge to see how to earn it.</p>
          </section>
          <section className="pixel panel">
            <div className="row between"><h2 style={{ margin: 0 }}><Sprite name="pot" size={24} /> My pantry</h2><Link to="/pantry" className="btn sm white">Edit</Link></div>
            <div className="chips" style={{ marginTop: 10 }}>
              {appliances.map((a) => <span key={a} className="chip static"><Sprite name={APPLIANCE[a]?.sprite} size={18} /> {APPLIANCE[a]?.name}</span>)}
            </div>
            <div className="chips" style={{ marginTop: 8 }}>
              {pantry.map((id) => ING[id] && <span key={id} className="pantry-item"><Sprite name={ING[id].sprite} size={20} /> {ING[id].name}</span>)}
            </div>
          </section>
          <button className="btn white sm" onClick={() => { if (window.confirm('Reset all prototype data on this device?')) { reset(); notify('Prototype data reset', 'pot'); } }}>Reset demo data</button>
        </aside>
      </div>
    </>
  );
}
