import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, RecipeCard, Stars } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { CHALLENGE, USERS } from '../data/meta.js';
import { avgRating, daysAgo, rankMatches } from '../lib/recipeMath.js';

function HeroScene() {
  return (
    <div className="hero-scene" aria-hidden="true">
      <div className="shelf" style={{ top: 110 }} />
      <div className="shelf" style={{ top: 250 }} />
      <div className="item float" style={{ left: '6%', top: 38 }}><Sprite name="kettle" size={72} /></div>
      <div className="item float d1" style={{ left: '34%', top: 46 }}><Sprite name="noodles" size={64} /></div>
      <div className="item float d2" style={{ left: '58%', top: 50 }}><Sprite name="honey" size={60} /></div>
      <div className="item float d3" style={{ left: '80%', top: 48 }}><Sprite name="tomato" size={60} /></div>
      <div className="item" style={{ left: '8%', top: 136 }}>
        <span className="steam" style={{ left: 44, top: 6 }} />
        <span className="steam" style={{ left: 64, top: 0, animationDelay: '.8s' }} />
        <span className="steam" style={{ left: 54, top: 10, animationDelay: '1.6s' }} />
        <Sprite name="ricecooker" size={118} />
      </div>
      <div className="item" style={{ left: '44%', top: 140 }}>
        <div className="speech small">Hungry?</div>
      </div>
      <div className="item float d1" style={{ left: '50%', top: 196 }}><Sprite name="egg" size={52} /></div>
      <div className="item float d2" style={{ left: '68%', top: 192 }}><Sprite name="bread" size={56} /></div>
      <div className="item float" style={{ left: '84%', top: 196 }}><Sprite name="tea" size={52} /></div>
    </div>
  );
}

export default function Home() {
  const { recipes, reviews, pantrySet, applianceSet } = useStore();
  const ready = rankMatches(recipes, pantrySet, applianceSet).filter((m) => m.status !== 'far').slice(0, 3);
  const popular = [...recipes]
    .map((r) => ({ r, score: avgRating(reviews.filter((x) => x.recipe === r.id)) * 10 + reviews.filter((x) => x.recipe === r.id).length }))
    .sort((a, b) => b.score - a.score).slice(0, 8).map((x) => x.r);
  const feed = reviews.filter((r) => r.madeIt).slice(0, 3);

  return (
    <>
      <section className="hero pixel">
        <div>
          <h1>What's cooking in your room?</h1>
          <p className="lead">Recipes for a kettle, a rice cooker, or nothing at all.</p>
          <div className="row">
            <Link to="/pantry" className="btn red"><Sprite name="pot" size={22} /> What can I cook?</Link>
            <Link to="/explore" className="btn white">Browse recipes</Link>
          </div>
        </div>
        <HeroScene />
      </section>

      {ready.length > 0 && (
        <section className="section">
          <div className="section-title">
            <h2>Cook now</h2>
            <Link to="/pantry" className="link">Edit pantry →</Link>
          </div>
          <div className="grid">{ready.map((m) => <RecipeCard key={m.recipe.id} recipe={m.recipe} match={m} />)}</div>
        </section>
      )}

      <Link to={`/explore?tag=${CHALLENGE.tag}`} className="banner pixel" style={{ textDecoration: 'none' }}>
        <Sprite name={CHALLENGE.sprite} size={56} className="float" />
        <div className="grow">
          <span className="small muted px">This week's challenge</span>
          <h3 style={{ margin: 0 }}>{CHALLENGE.title}</h3>
        </div>
        <span className="btn green sm">Join →</span>
      </Link>

      <section className="section">
        <div className="section-title"><h2>Made this week</h2></div>
        <div className="grid">
          {feed.map((rv) => {
            const recipe = recipes.find((r) => r.id === rv.recipe);
            if (!recipe) return null;
            const u = USERS[rv.user] || USERS.me;
            return (
              <Link key={rv.id} to={`/recipe/${recipe.id}`} className="card pixel">
                <div className="card-art" style={{ background: u.colour }}>
                  {rv.photo?.startsWith('data:') ? (
                    <img src={rv.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <Sprite name={rv.photo || recipe.sprite} size={84} />
                  )}
                </div>
                <div className="card-body">
                  <div className="row" style={{ gap: 8 }}>
                    <Avatar userId={rv.user} size={28} />
                    <b className="px">@{u.handle}</b>
                    <span className="small muted" style={{ marginLeft: 'auto' }}>{daysAgo(rv.date)}</span>
                  </div>
                  <p className="small" style={{ margin: '4px 0 0' }}>{rv.text}</p>
                  <div className="card-foot">
                    <span className="small muted">{recipe.title}</span>
                    <Stars value={rv.stars} size={14} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Popular</h2>
          <Link to="/explore" className="link">See all →</Link>
        </div>
        <div className="grid">{popular.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
      </section>
    </>
  );
}
