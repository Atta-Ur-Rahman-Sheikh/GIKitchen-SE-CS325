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
      <div className="item" style={{ left: '44%', top: 124 }}>
        <div className="speech small">Hungry? Let's see<br />what's in your room!</div>
      </div>
      <div className="item float d1" style={{ left: '50%', top: 196 }}><Sprite name="egg" size={52} /></div>
      <div className="item float d2" style={{ left: '68%', top: 192 }}><Sprite name="bread" size={56} /></div>
      <div className="item float" style={{ left: '84%', top: 196 }}><Sprite name="tea" size={52} /></div>
    </div>
  );
}

export default function Home() {
  const { recipes, reviews, pantrySet, applianceSet, pantry } = useStore();
  const ready = rankMatches(recipes, pantrySet, applianceSet).filter((m) => m.status !== 'far').slice(0, 3);
  const popular = [...recipes]
    .map((r) => ({ r, score: avgRating(reviews.filter((x) => x.recipe === r.id)) * 10 + reviews.filter((x) => x.recipe === r.id).length }))
    .sort((a, b) => b.score - a.score).slice(0, 8).map((x) => x.r);
  const feed = reviews.filter((r) => r.madeIt).slice(0, 6);
  const challengeCount = recipes.filter((r) => r.tags.includes(CHALLENGE.tag)).length;

  return (
    <>
      <section className="hero pixel">
        <div>
          <span className="tag butter">For GIKI hostelites</span>
          <h1 style={{ marginTop: 12 }}>Cook <span className="hl">cozy</span> meals with just a kettle.</h1>
          <p style={{ fontSize: '1.1rem' }}>
            Tell GIKitchen what's in your room. Find recipes you can make <b>right now</b>, see where to buy
            the missing bits on campus, and share your own creations with the community.
          </p>
          <div className="row">
            <Link to="/pantry" className="btn red"><Sprite name="pot" size={22} /> What can I cook?</Link>
            <Link to="/add" className="btn white"><Sprite name="sparkle" size={22} /> Share a recipe</Link>
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>{recipes.length} recipes · {reviews.length} reviews · 5 campus shops</p>
        </div>
        <HeroScene />
      </section>

      <section className="section">
        <div className="section-title">
          <h2><Sprite name="pot" size={30} /> Cook now with your pantry</h2>
          <Link to="/pantry" className="btn sm white">Edit pantry ({pantry.length} items)</Link>
        </div>
        {ready.length ? (
          <div className="grid">{ready.map((m) => <RecipeCard key={m.recipe.id} recipe={m.recipe} match={m} />)}</div>
        ) : (
          <div className="empty pixel">
            <Sprite name="hand" size={64} />
            <p>Add a few ingredients and appliances to see what you can make.</p>
            <Link to="/pantry" className="btn">Fill my pantry</Link>
          </div>
        )}
      </section>

      <section className="banner pixel">
        <Sprite name={CHALLENGE.sprite} size={80} className="float" />
        <div className="grow">
          <span className="tag pink">Weekly challenge · ends {new Date(CHALLENGE.ends).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
          <h2 style={{ margin: '8px 0 4px' }}>{CHALLENGE.title}</h2>
          <p style={{ margin: 0 }}>{CHALLENGE.desc}</p>
        </div>
        <Link to={`/explore?tag=${CHALLENGE.tag}`} className="btn green">See {challengeCount} kettle recipes</Link>
      </section>

      <section className="section">
        <div className="section-title">
          <h2><Sprite name="camera" size={30} /> Fresh from the hostels</h2>
          <span className="muted small">Recent "I made this!" posts</span>
        </div>
        <div className="grid">
          {feed.map((rv) => {
            const recipe = recipes.find((r) => r.id === rv.recipe);
            if (!recipe) return null;
            const u = USERS[rv.user] || USERS.me;
            return (
              <Link key={rv.id} to={`/recipe/${recipe.id}`} className="card pixel">
                <div className="card-art" style={{ background: u.colour, height: 150 }}>
                  {rv.photo?.startsWith('data:') ? (
                    <img src={rv.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <Sprite name={rv.photo || recipe.sprite} size={92} />
                  )}
                  <span className="badge-l tag butter">I made this!</span>
                </div>
                <div className="card-body">
                  <div className="row" style={{ gap: 8 }}>
                    <Avatar userId={rv.user} size={30} />
                    <div>
                      <b className="px">@{u.handle}</b>
                      <div className="small muted">{daysAgo(rv.date)} · {u.hostel}</div>
                    </div>
                  </div>
                  <p className="small" style={{ margin: '4px 0' }}>"{rv.text}"</p>
                  <div className="card-foot">
                    <span className="small px">{recipe.title}</span>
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
          <h2><Sprite name="heart" size={30} /> Campus favourites</h2>
          <Link to="/explore" className="btn sm white">Explore all</Link>
        </div>
        <div className="grid">{popular.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
      </section>

      <section className="section">
        <h2 className="center">How GIKitchen works</h2>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          {[
            ['hand', '1. Fill your pantry', 'Pick the ingredients and appliances in your room, from a kettle to nothing at all.'],
            ['pot', '2. Get matched', 'See recipes you can cook now, plus ones that are only missing an item or two.'],
            ['shop', '3. Find it on campus', 'Missing something? See which campus shop sells it and roughly what it costs.'],
            ['camera', '4. Share & inspire', 'Post an "I made this!" photo, rate recipes, and add your own for the next batch.'],
          ].map(([sp, t, d]) => (
            <div key={t} className="pixel panel center">
              <Sprite name={sp} size={56} />
              <h3 style={{ marginTop: 8 }}>{t}</h3>
              <p className="small muted" style={{ margin: 0 }}>{d}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
