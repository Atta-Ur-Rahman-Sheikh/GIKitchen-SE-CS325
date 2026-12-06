import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCES, MEAL_TYPES, TAGS } from '../data/meta.js';
import { ING } from '../data/ingredients.js';
import { avgRating, costPerServing, effortIndex } from '../lib/recipeMath.js';

const isMeat = (id) => ING[id]?.cat === 'Meat' || id === 'chicken';
const EFFORT = ['', 'Super easy', 'Easy', 'Medium', 'Takes effort', 'Project'];

function ChoiceChip({ on, onClick, children }) {
  return <button type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>{children}</button>;
}

function PixelRange({ label, value, min, max, step, onChange, show, ends }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="filter-box">
      <div className="filter-box-head"><span>{label}</span><b>{show(value)}</b></div>
      <input type="range" className="px-range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(+e.target.value)} style={{ '--pct': `${pct}%` }} aria-valuetext={show(value)} />
      <div className="range-ends"><span>{ends[0]}</span><span>{ends[1]}</span></div>
    </label>
  );
}

export default function Explore() {
  const { recipes, reviews } = useStore();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [meal, setMeal] = useState(() => params.get('meal') || '');
  const [appliance, setAppliance] = useState('');
  const [maxTime, setMaxTime] = useState(60);
  const [maxEffort, setMaxEffort] = useState(5);
  const [maxCost, setMaxCost] = useState(400);
  const [veg, setVeg] = useState(false);
  const [sort, setSort] = useState('popular');
  const [showFilters, setShowFilters] = useState(false);
  const [allTags, setAllTags] = useState(false);
  const tags = params.getAll('tag');

  const toggleTag = (t) => {
    const next = tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t];
    setParams(next.map((x) => ['tag', x]));
  };

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const rows = recipes.filter((r) => {
      if (term && !(`${r.title} ${r.desc} ${r.tags.join(' ')} ${r.ingredients.map((i) => ING[i.id]?.name).join(' ')}`.toLowerCase().includes(term))) return false;
      if (meal && r.meal !== meal) return false;
      if (appliance && !r.appliances.includes(appliance)) return false;
      if (maxTime < 60 && r.prep + r.cook > maxTime) return false; // the top of each slider means "any"
      if (effortIndex(r).score > maxEffort) return false;
      if (maxCost < 400 && costPerServing(r) > maxCost) return false;
      if (veg && r.ingredients.some((i) => isMeat(i.id))) return false;
      if (tags.length && !tags.every((t) => r.tags.includes(t))) return false;
      return true;
    });
    const rating = (r) => { const rs = reviews.filter((x) => x.recipe === r.id); return avgRating(rs) * 10 + rs.length; };
    const sorters = {
      popular: (a, b) => rating(b) - rating(a),
      effort: (a, b) => effortIndex(a).score - effortIndex(b).score,
      time: (a, b) => a.prep + a.cook - (b.prep + b.cook),
      cost: (a, b) => costPerServing(a) - costPerServing(b),
      newest: (a, b) => b.created.localeCompare(a.created),
    };
    return rows.sort(sorters[sort]);
  }, [recipes, reviews, q, meal, appliance, maxTime, maxEffort, maxCost, veg, tags, sort]);

  const active = [meal, appliance, maxTime < 60, maxEffort < 5, maxCost < 400, veg].filter(Boolean).length;
  const reset = () => { setQ(''); setMeal(''); setAppliance(''); setMaxTime(60); setMaxEffort(5); setMaxCost(400); setVeg(false); setParams([]); };

  return (
    <>
      <div className="page-head"><Sprite name="star" size={44} /><h1>Explore</h1></div>
      <section className="pixel panel" style={{ marginBottom: 24 }}>
        <div className="row" style={{ alignItems: 'stretch' }}>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search recipes or ingredients" aria-label="Search recipes" style={{ flex: 1, minWidth: 220 }} />
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by" style={{ width: 160 }}>
            <option value="popular">Most loved</option>
            <option value="effort">Least effort</option>
            <option value="time">Quickest</option>
            <option value="cost">Cheapest</option>
            <option value="newest">Newest</option>
          </select>
          <button type="button" className="btn white filters-toggle" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
            Filters{active ? ` (${active})` : ''}
          </button>
        </div>
        <div className="tag-wrap">
          {[...TAGS, ...tags.filter((t) => !TAGS.includes(t))].filter((t, i) => allTags || i < 7 || tags.includes(t)).map((t) => (
            <button key={t} type="button" className={`chip ${tags.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)} aria-pressed={tags.includes(t)}>#{t}</button>
          ))}
          {TAGS.length > 7 && (
            <button type="button" className="chip more-chip" onClick={() => setAllTags((v) => !v)} aria-expanded={allTags}>
              {allTags ? 'Less' : `+${TAGS.length - 7} more`}
            </button>
          )}
        </div>
        {showFilters && (
          <div className="filter-panel">
            <div className="filter-row">
              <span className="filter-label">Meal</span>
              <div className="chips">
                <ChoiceChip on={!meal} onClick={() => setMeal('')}>Any</ChoiceChip>
                {MEAL_TYPES.map((m) => <ChoiceChip key={m} on={meal === m} onClick={() => setMeal(meal === m ? '' : m)}>{m}</ChoiceChip>)}
              </div>
            </div>
            <div className="filter-row">
              <span className="filter-label">Appliance</span>
              <div className="chips">
                <ChoiceChip on={!appliance} onClick={() => setAppliance('')}>Any</ChoiceChip>
                {APPLIANCES.map((ap) => (
                  <ChoiceChip key={ap.id} on={appliance === ap.id} onClick={() => setAppliance(appliance === ap.id ? '' : ap.id)}>
                    <Sprite name={ap.sprite} size={18} /> {ap.id === 'none' ? 'None' : ap.name}
                  </ChoiceChip>
                ))}
              </div>
            </div>

            <div className="filter-boxes">
              <PixelRange label="Time" value={maxTime} min={5} max={60} step={5} onChange={setMaxTime}
                show={(v) => (v >= 60 ? 'Any' : `≤ ${v} min`)} ends={['5 min', '60+']} />
              <PixelRange label="Budget" value={maxCost} min={50} max={400} step={10} onChange={setMaxCost}
                show={(v) => (v >= 400 ? 'Any' : `≤ Rs ${v}`)} ends={['Rs 50', 'Rs 400+']} />
              <div className="filter-box">
                <div className="filter-box-head"><span>Effort</span><b>{maxEffort >= 5 ? 'Any' : `Up to ${EFFORT[maxEffort]}`}</b></div>
                <div className="effort-pick" role="radiogroup" aria-label="Maximum effort">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" role="radio" aria-checked={maxEffort === n} title={EFFORT[n]}
                      className={n <= maxEffort ? 'lit' : ''} onClick={() => setMaxEffort(n)}>
                      <Sprite name="flame" size={22} />
                    </button>
                  ))}
                </div>
                <div className="range-ends"><span>Easy</span><span>Project</span></div>
              </div>
            </div>

            <div>
              <ChoiceChip on={veg} onClick={() => setVeg((v) => !v)}><Sprite name="leaf" size={18} /> Vegetarian only</ChoiceChip>
            </div>
          </div>
        )}
        {(active > 0 || tags.length > 0 || q) && (
          <div className="row between" style={{ marginTop: 10 }}>
            <span className="small muted">{list.length} result{list.length === 1 ? '' : 's'}</span>
            <button className="btn sm white" onClick={reset}>Clear</button>
          </div>
        )}
      </section>
      {list.length ? (
        <div className="grid">{list.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
      ) : (
        <div className="empty pixel">
          <Sprite name="pot" size={70} />
          <p>No recipes match that yet.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn white" onClick={reset}>Clear filters</button>
            <Link to="/add" className="btn">Share one</Link>
          </div>
        </div>
      )}
    </>
  );
}
