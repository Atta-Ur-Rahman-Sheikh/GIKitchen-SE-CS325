import { Link, useParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, BackButton, RecipeCard, Stars } from '../components/ui.jsx';
import { BadgeGrid, useProfile } from '../components/Badges.jsx';
import { useStore } from '../state/store.jsx';
import { chefLevel } from '../data/meta.js';
import { daysAgo } from '../lib/recipeMath.js';

const ROLE = { admin: ['Admin', 'butter'], moderator: ['Moderator', 'mint'] };

/** Anyone's public profile: what they cook, share and help with. */
export default function UserPage() {
  const { handle } = useParams();
  const { me, recipes, reviews } = useStore();
  const { data, error, reload } = useProfile(handle);

  if (error) {
    return (
      <div className="empty pixel">
        <Sprite name="chefhat" size={72} />
        <h2>Cook not found</h2>
        <p className="muted">{error}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <BackButton />
          <button type="button" className="btn sm" onClick={reload}>Try again</button>
        </div>
      </div>
    );
  }
  if (!data) return <p className="muted px" style={{ padding: 40, textAlign: 'center' }}><Sprite name="kettle" size={28} className="bob" /> Loading…</p>;

  const { user: u, stats: s } = data;
  const mine = me?.id === u.id;
  const theirRecipes = recipes.filter((r) => r.author === u.id);
  const theirReviews = reviews.filter((r) => r.user === u.id).slice(0, 6);
  const role = ROLE[u.role];

  return (
    <>
      <div className="back-row">
        <BackButton />
      </div>
      <section className="pixel panel row profile-head">
        <Avatar userId={u.id} size={96} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ marginBottom: 2 }}>{u.name}</h1>
          <p className="muted" style={{ margin: 0 }}>@{u.handle}{u.hostel ? ` · ${u.hostel}` : ''} · joined {daysAgo(u.joined)}</p>
          {u.bio && <p style={{ margin: '6px 0 0' }}>{u.bio}</p>}
          <div className="row" style={{ marginTop: 10, gap: 8 }}>
            <span className="tag butter">Chef level {chefLevel(s)}</span>
            {role && <span className={`tag ${role[1]}`}>{role[0]}</span>}
          </div>
        </div>
        {mine && (
          <div className="row profile-actions">
            <span className="small muted">This is how others see you.</span>
            <Link to="/me" className="btn sm">Go to my kitchen</Link>
          </div>
        )}
      </section>

      <div className="stat-row">
        {[['pot', s.published, 'recipes shared'], ['chefhat', s.cooked, 'cooked'], ['star', s.reviews, 'reviews'], ['hand', s.answers, 'answers'], ['heart', s.cooksReceived, 'times others cooked their recipes']].map(([sp, n, l]) => (
          <div key={l} className="pixel panel stat-tile"><Sprite name={sp} size={26} /><b className="px">{n}</b><span className="small muted">{l}</span></div>
        ))}
      </div>

      <div className="two-col" style={{ marginTop: 22 }}>
        <div className="stack">
          <section>
            <div className="section-title"><h2>Recipes by @{u.handle}</h2></div>
            {theirRecipes.length ? <div className="grid">{theirRecipes.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
              : <div className="empty pixel"><Sprite name="sparkle" size={56} /><p className="muted">No published recipes yet.</p></div>}
          </section>
          {theirReviews.length > 0 && (
            <section className="pixel panel">
              <h2>Recent reviews</h2>
              {theirReviews.map((rv) => {
                const r = recipes.find((x) => x.id === rv.recipe);
                if (!r) return null;
                return (
                  <div key={rv.id} className="review">
                    <Sprite name={r.sprite} size={32} />
                    <div>
                      <div className="row" style={{ gap: 8 }}>
                        <Link to={`/recipe/${r.id}`} className="px"><b>{r.title}</b></Link>
                        <Stars value={rv.stars} size={14} />
                        {rv.madeIt && <span className="tag butter">made it</span>}
                        <span className="small muted">{daysAgo(rv.date)}</span>
                      </div>
                      {rv.text && <p style={{ margin: '4px 0 0' }}>{rv.text}</p>}
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>
        <aside className="stack">
          <section className="pixel panel">
            <h2>Badges</h2>
            <BadgeGrid stats={s} compact />
          </section>
        </aside>
      </div>
    </>
  );
}
