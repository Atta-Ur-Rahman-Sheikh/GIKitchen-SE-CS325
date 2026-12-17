import { useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMobileList } from '../lib/useMobileList.js';
import Sprite from '../pixel/Sprite.jsx';
import { getSprite } from '../pixel/sprites.js';
import { useTheme } from '../components/ThemePicker.jsx';
import { Avatar, RatingPill, RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { ANNOUNCEMENT, CHALLENGE } from '../data/meta.js';
import { discussionLink } from '../components/PostLike.jsx';
import { isPhoto } from '../lib/api.js';
import { avgRating, campusToday, daysAgo, rankMatches } from '../lib/recipeMath.js';

// Retint only the kitchen illustration. Recipe and profile sprites keep their original palette.
const cooker = { u: 'var(--cooker-band)' };
const kettle = { x: 'var(--kettle)' };

// Sprites have empty rows at the bottom; pull them down so they sit on surfaces.
function Prop({ name, size, className = '', tints }) {
  const { grid } = getSprite(name);
  let gap = 0;
  while (gap < grid.length && !/[^.]/.test(grid[grid.length - 1 - gap])) gap++;
  return <Sprite name={name} size={size} className={className} tints={tints} style={{ marginBottom: -(size * gap) / grid.length }} />;
}

function HeroScene() {
  const theme = useTheme();
  return (
    <div className="room" aria-hidden="true">
      <div className="room-window">
        <span className="sun" />
        <Sprite name="moon" size={30} className="night-moon" />
        <span className="cloud" style={{ left: 14, top: 40 }} />
        <span className="cloud" style={{ right: 10, top: 22, width: 30 }} />
      </div>

      <div className="room-shelf">
        <div className="shelf-items">
          <Prop name="honey" size={44} />
          <Prop name="spice" size={44} />
          <Prop name="noodles" size={46} />
          <Prop name="tomato" size={40} />
        </div>
        <div className="shelf-board" />
      </div>

      <div className="desk">
        <div className="desk-items">
          <Prop name="kettle" size={70} tints={kettle} />
          <div className="mascot">
            <div className="speech-up">Let's cook!</div>
            <span className="steam" style={{ left: '42%', top: 4 }} />
            <span className="steam" style={{ left: '56%', top: 0, animationDelay: '.8s' }} />
            <span className="steam" style={{ left: '49%', top: 8, animationDelay: '1.6s' }} />
            <Prop name="ricecooker" size={112} className="bob" tints={cooker} />
          </div>
          <Prop name="daal" size={56} />
          <Prop name={theme.sprite} size={46} />
        </div>
        <div className="desk-top" />
        <div className="desk-front"><span /><span /></div>
      </div>
    </div>
  );
}

function PhoneHeader() {
  const { me } = useStore();
  const navigate = useNavigate();
  function search(event) {
    event.preventDefault();
    const q = event.currentTarget.elements.query.value.trim();
    navigate(q ? '/explore?q=' + encodeURIComponent(q) : '/explore');
  }
  return (
    <section className="home-start pixel">
      <h1>What's cooking?<Sprite name="ricecooker" size={44} tints={cooker} /></h1>
      <form role="search" onSubmit={search}>
        <input name="query" type="search" placeholder="Recipe or ingredient" aria-label="Search recipes or ingredients" enterKeyHint="search" />
        <button className="btn" aria-label="Search recipes"><Sprite name="search" size={24} /></button>
      </form>
      <div className="home-shortcuts">
        <Link to="/pantry" className="btn red">What can I cook?</Link>
        {me ? <Link to="/me?tab=favs" className="btn white"><Sprite name="heart" size={17} />Saved</Link>
          : <Link to="/explore" className="btn white">Browse all</Link>}
      </div>
    </section>
  );
}

export default function Home() {
  const { mobile, remember } = useMobileList();
  const [params, setParams] = useSearchParams();
  const switcher = useRef(null);
  const { recipes, reviews, pantrySet, applianceSet, userOf } = useStore();
  const ready = rankMatches(recipes, pantrySet, applianceSet).filter((m) => m.status !== 'far').slice(0, 3);
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const reviewsByRecipe = new Map();
  const cookedAll = [];
  for (const review of reviews) {
    if (!recipeById.has(review.recipe)) continue;
    if (!reviewsByRecipe.has(review.recipe)) reviewsByRecipe.set(review.recipe, []);
    reviewsByRecipe.get(review.recipe).push(review);
    if (review.madeIt) cookedAll.push(review);
  }
  const popular = recipes
    .map((r) => {
      const ratings = reviewsByRecipe.get(r.id) || [];
      return { r, score: avgRating(ratings) * 10 + ratings.length };
    })
    .sort((a, b) => b.score - a.score).slice(0, 8).map((x) => x.r);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const thisWeek = cookedAll.filter((r) => String(r.date).slice(0, 10) >= weekAgo);
  const feed = (thisWeek.length ? thisWeek : cookedAll).slice(0, 3);

  const sections = [
    ...(ready.length ? [['matches', 'For you']] : []),
    ['popular', 'Popular'],
    ...(feed.length ? [['recent', 'Recent']] : []),
  ];
  const current = sections.find(([id]) => id === params.get('feed'))?.[0] || sections[0][0];
  const visible = (id) => !mobile || current === id;

  function choose(id) {
    if (id !== current) setParams({ feed: id }, { replace: true });
    // Stay below the sticky header when switching a scrolled list.
    const bar = switcher.current;
    if (bar.getBoundingClientRect().top <= parseFloat(getComputedStyle(bar).top) + 1) {
      bar.parentElement.scrollIntoView({ block: 'start' });
    }
  }

  const challenge = CHALLENGE.active && (!CHALLENGE.ends || CHALLENGE.ends >= campusToday()) && (
    <Link to={`/explore?tag=${CHALLENGE.tag}`} className="banner pixel" style={{ textDecoration: 'none' }}>
      <Sprite name={CHALLENGE.sprite} size={56} className="float" />
      <div className="grow">
        <span className="small muted px">This week's challenge</span>
        <h3 style={{ margin: 0 }}>{CHALLENGE.title}</h3>
      </div>
      <span className="btn green sm">Join →</span>
    </Link>
  );

  return (
    <div className="home-page" onClickCapture={remember}>
      {ANNOUNCEMENT.active && ANNOUNCEMENT.text && (
        <div className="announce pixel" role="status"><Sprite name="bell" size={24} /> <span>{ANNOUNCEMENT.text}</span></div>
      )}
      {mobile ? <PhoneHeader /> : <section className="hero pixel">
        <div>
          <h1>What's cooking in your room?</h1>
          <p className="lead">Recipes for a kettle, a rice cooker, or nothing at all.</p>
          <div className="row">
            <Link to="/pantry" className="btn red"><Sprite name="pot" size={22} /> What can I cook?</Link>
            <Link to="/explore" className="btn white">Browse recipes</Link>
          </div>
        </div>
        <HeroScene />
      </section>}
      {mobile && challenge}
      <div className="home-lists mobile-recipes">
        {mobile && sections.length > 1 && (
          <div className="phone-switch" ref={switcher} role="group" aria-label="Home sections">
            {sections.map(([id, label]) => <button key={id} aria-pressed={current === id}
              onClick={() => choose(id)}>{label}</button>)}
          </div>
        )}

        {visible('matches') && ready.length > 0 && (
          <section className="section">
            <div className="section-title">
              <h2>Pantry picks</h2>
              <Link to="/pantry" className="btn sm white">Edit pantry</Link>
            </div>
            <div className="grid">{ready.map((m) => <RecipeCard key={m.recipe.id} recipe={m.recipe} match={m} />)}</div>
          </section>
        )}

        {!mobile && challenge}

        {visible('recent') && feed.length > 0 && (
          <section className="section">
            <div className="section-title"><h2>{thisWeek.length ? 'Made this week' : 'Recently made'}</h2></div>
            <div className="grid">
              {feed.map((rv) => {
                const recipe = recipeById.get(rv.recipe);
                const u = userOf(rv.user);
                return (
                  <Link key={rv.id} to={mobile ? discussionLink(recipe.id, 'reviews', rv.id) : `/recipe/${recipe.id}`} className="card pixel">
                    <div className="card-art" style={{ backgroundColor: u.colour }}>
                      {isPhoto(rv.photo) ? (
                        <img src={rv.photo} alt="" loading="lazy" decoding="async" className="cover-img" />
                      ) : (
                        <Sprite name={rv.photo || recipe.sprite} size={84} />
                      )}
                    </div>
                    <div className="card-body">
                      <div className="row" style={{ gap: 8 }}>
                        <Avatar userId={rv.user} size={28} />
                        <b className="px">{u.name}</b>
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

        {visible('popular') && <section className="section">
          <div className="section-title">
            <h2>{mobile ? 'Top rated' : 'Popular'}</h2>
            <Link to="/explore" className="btn sm white">See all recipes</Link>
          </div>
          <div className="grid">{popular.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
          {!popular.length && <p className="muted">No published recipes yet.</p>}
        </section>}
      </div>
    </div>
  );
}
