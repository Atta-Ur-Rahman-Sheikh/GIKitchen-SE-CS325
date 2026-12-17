import BadgeArt from '../pixel/BadgeMedal.jsx';
import PostLike, { discussionLink } from '../components/PostLike.jsx';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { BackButton, RecipeCard, Stars } from '../components/ui.jsx';
import { BadgeGrid, useProfile } from '../components/Badges.jsx';
import { useStore } from '../state/store.jsx';
import { daysAgo } from '../lib/recipeMath.js';
import ProfileHeader from '../components/ProfileHeader.jsx';
import { badgeProgress } from '../data/meta.js';

/** Anyone's public profile: what they cook, share and help with. */
export default function UserPage() {
  const { handle } = useParams();
  const { me, recipes, reviews } = useStore();
  const [params, setParams] = useSearchParams();
  const { data, error, status, reload } = useProfile(handle);

  if (error) {
    return (
      <div className="empty pixel">
        <Sprite name="chefhat" size={72} />
        <h2>{status === 404 ? 'Cook not found' : 'Couldn’t load profile'}</h2>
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
  const published = new Map(recipes.map((r) => [r.id, r]));
  const theirReviews = reviews.filter((r) => r.user === u.id && published.has(r.recipe));
  const badges = badgeProgress(s).filter((b) => b.earned);
  const sections = [
    ['recipes', 'Recipes', 'book', theirRecipes.length],
    ['badges', 'Badges', 'medal', badges.length],
    ['reviews', 'Reviews', 'star', theirReviews.length],
  ];
  const tab = sections.find(([id]) => id === params.get('tab'))?.[0] || 'recipes';
  const select = (id) => setParams({ tab: id }, { replace: true });

  return (
    <>
      <ProfileHeader
        key={u.id}
        user={u}
        stats={s}
        joined={u.joined}
        showNext={mine}
        cover={<>
          <BackButton to="/explore" />
          {mine && <Link to="/me" className="btn sm">My kitchen</Link>}
        </>}
        actions={badges.length > 0 && (
          <button className="btn sm white badge-showcase" onClick={() => select('badges')}>
            {badges.slice(0, 3).map((b) => <BadgeArt key={b.id} badge={b} />)}
            {badges.length} {badges.length === 1 ? 'badge' : 'badges'}
          </button>
        )}
      />
      <nav className="me-sections public-sections" aria-label="Public profile">
        {sections.map(([id, label, icon, count]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => select(id)}>
            <Sprite name={icon} size={24} /><span>{label}</span><small>{count}</small>
          </button>
        ))}
      </nav>
      <div className="me-content mobile-recipes">
        {tab === 'recipes' && (theirRecipes.length ? (
          <div className="grid">{theirRecipes.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
        ) : (
          <div className="empty pixel">
            <Sprite name="book" size={56} />
            <p className="muted">No published recipes yet.</p>
            {mine && <Link to="/add" className="btn">Share your first</Link>}
          </div>
        ))}
        {tab === 'badges' && (badges.length ? (
          <section className="pixel panel">
            <h2>Badges</h2>
            <BadgeGrid stats={s} earnedOnly />
          </section>
        ) : (
          <div className="empty pixel">
            <Sprite name="medal" size={56} />
            <p className="muted">No badges earned yet.</p>
            {mine && <Link className="btn" to="/me?tab=badges">See how to earn badges</Link>}
          </div>
        ))}
        {tab === 'reviews' && (theirReviews.length ? (
          <section className="pixel panel">
            <h2>Reviews</h2>
            {theirReviews.map((rv) => {
              const r = published.get(rv.recipe);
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
                    <div className="post-actions">
                      <PostLike kind="reviews" post={rv} />
                      <Link className="reply-toggle" to={discussionLink(rv.recipe, 'reviews', rv.id)}>
                        {rv.replies.length ? rv.replies.length + (rv.replies.length === 1 ? ' reply' : ' replies') : 'Reply'}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        ) : (
          <div className="empty pixel"><Sprite name="chat" size={56} /><p className="muted">No reviews yet.</p></div>
        ))}
      </div>
    </>
  );
}
