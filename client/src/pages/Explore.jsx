import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { RecipeCard } from '../components/ui.jsx';
import { useStore } from '../state/store.jsx';
import { APPLIANCES, MEAL_TYPES, TAGS } from '../data/meta.js';
import { ING } from '../data/ingredients.js';
import { avgRating, costPerServing, effortIndex } from '../lib/recipeMath.js';

const MEAT = new Set(['chicken']);

export default function Explore() {
  const { recipes, reviews } = useStore();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [meal, setMeal] = useState('');
  const [appliance, setAppliance] = useState('');
  const [maxTime, setMaxTime] = useState(60);
  const [maxEffort, setMaxEffort] = useState(5);
  const [maxCost, setMaxCost] = useState(400);
  const [veg, setVeg] = useState(false);
  const [sort, setSort] = useState('popular');
  const [showFilters, setShowFilters] = useState(false);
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
      if (r.prep + r.cook > maxTime) return false;
      if (effortIndex(r).score > maxEffort) return false;
      if (costPerServing(r) > maxCost) return false;
      if (veg && r.ingredients.some((i) => MEAT.has(i.id))) return false;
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
        <div className="tag-scroll" style={{ marginTop: 14 }}>
          {TAGS.map((t) => (
            <button key={t} className={`chip ${tags.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)} aria-pressed={tags.includes(t)}>#{t}</button>
          ))}
        </div>
        {showFilters && (
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14, marginTop: 16 }}>
          <label className="field"><span>Meal</span>
            <select value={meal} onChange={(e) => setMeal(e.target.value)}><option value="">Any</option>{MEAL_TYPES.map((m) => <option key={m}>{m}</option>)}</select>
          </label>
          <label className="field"><span>Appliance</span>
            <select value={appliance} onChange={(e) => setAppliance(e.target.value)}><option value="">Any</option>{APPLIANCES.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          </label>
          <label className="field"><span>Max time: {maxTime} min</span>
            <input type="range" min={5} max={60} step={5} value={maxTime} onChange={(e) => setMaxTime(+e.target.value)} style={{ width: '100%' }} />
          </label>
          <label className="field"><span>Max effort: {maxEffort}/5</span>
            <input type="range" min={1} max={5} value={maxEffort} onChange={(e) => setMaxEffort(+e.target.value)} style={{ width: '100%' }} />
          </label>
          <label className="field"><span>Budget: ≤ Rs {maxCost}/serving</span>
            <input type="range" min={50} max={400} step={10} value={maxCost} onChange={(e) => setMaxCost(+e.target.value)} style={{ width: '100%' }} />
          </label>
          <label className="field row" style={{ gap: 8, alignSelf: 'center' }}>
            <input type="checkbox" checked={veg} onChange={(e) => setVeg(e.target.checked)} /> Vegetarian
          </label>
        </div>
        )}
        {(active > 0 || tags.length > 0 || q) && (
          <div className="row between" style={{ marginTop: 10 }}>
            <span className="small muted">{list.length} result{list.length === 1 ? '' : 's'}</span>
            <button className="text-btn" onClick={reset}>Clear</button>
          </div>
        )}
      </section>
      {list.length ? (
        <div className="grid">{list.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
      ) : (
        <div className="empty pixel"><Sprite name="pot" size={70} /><p>No matches.</p></div>
      )}
    </>
  );
}
