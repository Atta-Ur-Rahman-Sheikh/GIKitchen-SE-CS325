import { Link } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { Avatar, RatingPill, RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { ANNOUNCEMENT, CHALLENGE } from '../data/meta.js';
import { isPhoto } from '../lib/api.js';
import { avgRating, campusToday, daysAgo, rankMatches } from '../lib/recipeMath.js';

// Sprites have empty rows at the bottom; pull them down so they sit on surfaces.
function Prop({ name, size, gap = 2, className = '' }) {
  return <Sprite name={name} size={size} className={className} style={{ marginBottom: -(size * gap) / 16 }} />;
}

function HeroScene() {
  return (
    <div className="room" aria-hidden="true">
      <div className="room-window">
        <span className="sun" />
        <span className="cloud" style={{ left: 14, top: 40 }} />
        <span className="cloud" style={{ left: 62, top: 22, width: 30 }} />
      </div>

      <div className="room-shelf">
        <div className="shelf-items">
          <Prop name="honey" size={44} />
          <Prop name="spice" size={44} />
          <Prop name="noodles" size={46} />
          <Prop name="tomato" size={40} gap={3} />
        </div>
        <div className="shelf-board" />
      </div>

      <div className="desk">
        <div className="desk-items">
          <Prop name="kettle" size={70} />
          <div className="mascot">
            <div className="speech-up">Let's cook!</div>
            <span className="steam" style={{ left: '42%', top: 4 }} />
            <span className="steam" style={{ left: '56%', top: 0, animationDelay: '.8s' }} />
            <span className="steam" style={{ left: '49%', top: 8, animationDelay: '1.6s' }} />
            <Prop name="ricecooker" size={112} gap={1} className="bob" />
          </div>
          <Prop name="daal" size={56} />
          <Prop name="tea" size={46} gap={1} />
        </div>
        <div className="desk-top" />
        <div className="desk-front"><span /><span /></div>
      </div>
    </div>
  );
}

export default function Home() {
  const { recipes, reviews, pantrySet, applianceSet, userOf } = useStore();
  const ready = rankMatches(recipes, pantrySet, applianceSet).filter((m) => m.status !== 'far').slice(0, 3);
  const popular = [...recipes]
    .map((r) => ({ r, score: avgRating(reviews.filter((x) => x.recipe === r.id)) * 10 + reviews.filter((x) => x.recipe === r.id).length }))
    .sort((a, b) => b.score - a.score).slice(0, 8).map((x) => x.r);
  const cookedAll = reviews.filter((r) => r.madeIt && recipes.some((x) => x.id === r.recipe));
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const thisWeek = cookedAll.filter((r) => String(r.date).slice(0, 10) >= weekAgo);
  const feed = (thisWeek.length ? thisWeek : cookedAll).slice(0, 3);

  return (
    <>
      {ANNOUNCEMENT.active && ANNOUNCEMENT.text && (
        <div className="announce pixel" role="status"><Sprite name="sparkle" size={24} /> <span>{ANNOUNCEMENT.text}</span></div>
      )}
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
            <Link to="/pantry" className="btn sm white">Edit pantry</Link>
          </div>
          <div className="grid">{ready.map((m) => <RecipeCard key={m.recipe.id} recipe={m.recipe} match={m} />)}</div>
        </section>
      )}

      {CHALLENGE.active && (!CHALLENGE.ends || CHALLENGE.ends >= campusToday()) && (
      <Link to={`/explore?tag=${CHALLENGE.tag}`} className="banner pixel" style={{ textDecoration: 'none' }}>
        <Sprite name={CHALLENGE.sprite} size={56} className="float" />
        <div className="grow">
          <span className="small muted px">This week's challenge</span>
          <h3 style={{ margin: 0 }}>{CHALLENGE.title}</h3>
        </div>
        <span className="btn green sm">Join →</span>
      </Link>
      )}

      {feed.length > 0 && (
      <section className="section">
        <div className="section-title"><h2>{thisWeek.length ? 'Made this week' : 'Recently made'}</h2></div>
        <div className="grid">
          {feed.map((rv) => {
            const recipe = recipes.find((r) => r.id === rv.recipe);
            if (!recipe) return null;
            const u = userOf(rv.user);
            return (
              <Link key={rv.id} to={`/recipe/${recipe.id}`} className="card pixel">
                <div className="card-art" style={{ background: u.colour }}>
                  {isPhoto(rv.photo) ? (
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
                  {rv.text && <p className="small" style={{ margin: '4px 0 0' }}>{rv.text}</p>}
                  <div className="card-foot">
                    <span className="small muted">{recipe.title}</span>
                    <RatingPill value={rv.stars} count={1} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
      )}

      <section className="section">
        <div className="section-title">
          <h2>Popular</h2>
          <Link to="/explore" className="btn sm white">See all recipes</Link>
        </div>
        <div className="grid">{popular.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
      </section>
    </>
  );
}
