import { useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Sprite from '../pixel/Sprite.jsx';
import { useMobileList } from '../lib/useMobileList.js';
import { Modal, RecipeCard } from '../components/ui.jsx';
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

const DEFAULTS = { meal: '', appliance: '', time: 60, cost: 400, effort: 5, veg: false, tags: [] };
const SORTS = { popular: 'Most loved', effort: 'Least effort', time: 'Quickest', cost: 'Cheapest', newest: 'Newest' };

function readFilters(params) {
  function range(key, min, step) {
    const n = Number(params.get(key));
    return n >= min && n <= DEFAULTS[key] && n % step === 0 ? n : DEFAULTS[key];
  }
  return {
    meal: params.get('meal') || '',
    appliance: params.get('appliance') || '',
    time: range('time', 5, 5), cost: range('cost', 50, 10), effort: range('effort', 1, 1),
    veg: params.get('veg') === '1',
    tags: [...new Set(params.getAll('tag').filter(Boolean))],
  };
}

function filterRecipes(recipes, q, filters) {
  const { meal, appliance, time: maxTime, cost: maxCost, effort: maxEffort, veg, tags } = filters;
  const term = q.trim().toLowerCase();
  return recipes.filter((r) => {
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
}

function Tags({ tags, change, expanded = false }) {
  const [all, setAll] = useState(false);
  const choices = [...new Set([...TAGS, ...tags])];
  return <div className="tag-wrap">
    {choices.filter((t, i) => expanded || all || i < 7 || tags.includes(t)).map((t) => (
      <ChoiceChip key={t} on={tags.includes(t)}
        onClick={() => change({ tags: tags.includes(t) ? tags.filter((v) => v !== t) : [...tags, t] })}>#{t}</ChoiceChip>
    ))}
    {!expanded && choices.length > 7 && (
      <button type="button" className="chip more-chip" onClick={() => setAll(!all)} aria-expanded={all}>
        {all ? 'Less' : `+${choices.length - 7} more`}
      </button>
    )}
  </div>;
}

function FilterOptions({ value, change, mobile = false }) {
  const { meal, appliance, time: maxTime, cost: maxCost, effort: maxEffort, veg, tags } = value;
  const setMeal = (meal) => change({ meal });
  const setAppliance = (appliance) => change({ appliance });
  const vegetarian = <ChoiceChip on={veg} onClick={() => change({ veg: !veg })}>
    <Sprite name="leaf" size={18} /> Vegetarian only
  </ChoiceChip>;
  return <div className="filter-panel">
    {mobile ? <>
      <label>Meal<select value={meal} onChange={(e) => setMeal(e.target.value)}>
        <option value="">Any meal</option>
        {MEAL_TYPES.map((m) => <option key={m}>{m}</option>)}
      </select></label>
      <label>Appliance<select value={appliance} onChange={(e) => setAppliance(e.target.value)}>
        <option value="">Any appliance</option>
        {APPLIANCES.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>
      <div>{vegetarian}</div>
    </> : <>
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
    </>}
    <div className="filter-boxes">
      <PixelRange label="Time" value={maxTime} min={5} max={60} step={5} onChange={(time) => change({ time })}
        show={(v) => (v >= 60 ? 'Any' : `≤ ${v} min`)} ends={['5 min', '60+']} />
      <PixelRange label="Budget" value={maxCost} min={50} max={400} step={10} onChange={(cost) => change({ cost })}
        show={(v) => (v >= 400 ? 'Any' : `≤ Rs ${v}`)} ends={['Rs 50', 'Rs 400+']} />
      <div className="filter-box">
        <div className="filter-box-head"><span>Effort</span><b>{maxEffort >= 5 ? 'Any' : `Up to ${EFFORT[maxEffort]}`}</b></div>
        <div className="effort-pick" role="radiogroup" aria-label="Maximum effort">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={maxEffort === n} aria-label={n === 5 ? 'Any effort' : EFFORT[n]} title={EFFORT[n]}
              className={n <= maxEffort ? 'lit' : ''} onClick={() => change({ effort: n })}>
              <Sprite name="flame" size={22} outline={n > maxEffort} />
            </button>
          ))}
        </div>
        <div className="range-ends"><span>Easy</span><span>Project</span></div>
      </div>
    </div>

    {mobile ? <div><b>Tags</b><Tags tags={tags} change={change} expanded /></div> : <div>{vegetarian}</div>}
  </div>;
}

function FilterSheet({ recipes, query, filters, close, apply }) {
  const [draft, setDraft] = useState(filters);
  const count = filterRecipes(recipes, query, draft).length;
  return <Modal label="Recipe filters" onClose={close}>
    <h2>Filters</h2>
    <div className="sheet-filters">
      <FilterOptions mobile value={draft} change={(patch) => setDraft({ ...draft, ...patch })} />
    </div>
    <div className="sheet-actions">
      <button className="btn sm white" onClick={() => setDraft(DEFAULTS)}>Reset</button>
      <button className="btn sm" disabled={!count} onClick={() => apply(draft)}>
        <span aria-live="polite">{count ? `Show ${count} recipe${count === 1 ? '' : 's'}` : 'No matches'}</span>
      </button>
    </div>
  </Modal>;
}

function activeChoices({ meal, appliance, time, effort, cost, veg, tags }) {
  return [
    meal && [meal, { meal: '' }],
    appliance && [APPLIANCES.find((a) => a.id === appliance)?.name || appliance, { appliance: '' }],
    time < 60 && ['≤ ' + time + ' min', { time: 60 }],
    cost < 400 && ['≤ Rs ' + cost, { cost: 400 }],
    effort < 5 && ['Up to ' + EFFORT[effort], { effort: 5 }],
    veg && ['Vegetarian', { veg: false }],
    ...tags.map((t) => ['#' + t, { tags: tags.filter((v) => v !== t) }]),
  ].filter(Boolean);
}

export default function Explore() {
  const { recipes, reviews } = useStore();
  const { mobile, remember } = useMobileList();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const searchRef = useRef(null);
  const sheetOpen = mobile && location.state?.filterSheet;
  const [showFilters, setShowFilters] = useState(false);
  const q = params.get('q') || '';
  const sort = Object.hasOwn(SORTS, params.get('sort')) ? params.get('sort') : 'popular';
  const filters = useMemo(() => readFilters(params), [params]);
  const choices = activeChoices(filters);
  const active = choices.length - filters.tags.length;
  const quickOnly = !filters.meal && !filters.appliance && !filters.tags.length &&
    filters.effort === DEFAULTS.effort && [15, DEFAULTS.time].includes(filters.time) &&
    [100, DEFAULTS.cost].includes(filters.cost);

  function update({ query = q, order = sort, values = filters }) {
    const next = new URLSearchParams();
    if (query) next.set('q', query);
    if (order !== 'popular') next.set('sort', order);
    for (const key of ['meal', 'appliance', 'time', 'cost', 'effort']) {
      if (values[key] !== DEFAULTS[key]) next.set(key, values[key]);
    }
    if (values.veg) next.set('veg', '1');
    for (const t of values.tags) next.append('tag', t);
    setParams(next, { replace: true });
    if (mobile) window.scrollTo(0, 0);
  }
  const change = (patch) => update({ values: { ...filters, ...patch } });
  const reset = () => update({ query: '', values: DEFAULTS });

  const list = useMemo(() => {
    const rows = filterRecipes(recipes, q, filters);
    const ratings = new Map();
    if (sort === 'popular') {
      const grouped = new Map();
      for (const review of reviews) {
        if (!grouped.has(review.recipe)) grouped.set(review.recipe, []);
        grouped.get(review.recipe).push(review);
      }
      for (const [id, group] of grouped) ratings.set(id, avgRating(group) * 10 + group.length);
    }
    const sorters = {
      popular: (a, b) => (ratings.get(b.id) || 0) - (ratings.get(a.id) || 0),
      effort: (a, b) => effortIndex(a).score - effortIndex(b).score,
      time: (a, b) => a.prep + a.cook - (b.prep + b.cook),
      cost: (a, b) => costPerServing(a) - costPerServing(b),
      newest: (a, b) => b.created.localeCompare(a.created),
    };
    return rows.sort(sorters[sort]);
  }, [recipes, reviews, q, filters, sort]);

  const search = <input ref={searchRef} type="search" value={q} onChange={(e) => update({ query: e.target.value })}
    placeholder={mobile ? 'Recipe or ingredient' : 'Search recipes or ingredients'} aria-label="Search recipes or ingredients" enterKeyHint="search"
    onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }} />;
  const sorting = <select value={sort} onChange={(e) => update({ order: e.target.value })} aria-label="Sort by">
    {Object.entries(SORTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
  </select>;
  const results = <span className="small muted" role="status">{list.length} result{list.length === 1 ? '' : 's'}</span>;

  return (
    <div className="explore-page mobile-recipes" onClickCapture={remember}>
      <div className="page-head"><Sprite name="search" size={mobile ? 30 : 44} /><h1>Explore</h1>{mobile && results}</div>
      {mobile ? <>
        <div className="explore-tools">
          <div className="explore-search">
            {search}
            {q && <button type="button" aria-label="Clear search" onClick={() => {
              update({ query: '' });
              searchRef.current.focus({ preventScroll: true });
            }}>✕</button>}
          </div>
          {sorting}
          <button className="btn filters-toggle" aria-haspopup="dialog" aria-expanded={!!sheetOpen}
            onClick={() => setParams(params, { state: { filterSheet: true } })}>
            Filters{choices.length ? ` (${choices.length})` : ''}
          </button>
        </div>
        <div className="explore-choices" role="group" aria-label="Active and quick filters">
          {quickOnly ? <>
            <ChoiceChip on={filters.time === 15} onClick={() => change({ time: filters.time === 15 ? DEFAULTS.time : 15 })}>≤ 15 min</ChoiceChip>
            <ChoiceChip on={filters.cost === 100} onClick={() => change({ cost: filters.cost === 100 ? DEFAULTS.cost : 100 })}>≤ Rs 100</ChoiceChip>
            <ChoiceChip on={filters.veg} onClick={() => change({ veg: !filters.veg })}>Vegetarian</ChoiceChip>
          </> : <>
            <button className="chip" onClick={() => update({ values: DEFAULTS })}>Clear filters</button>
            {choices.map(([name, patch], i) => (
              <button key={i} className="chip on" aria-label={'Remove ' + name} onClick={() => change(patch)}>{name} ×</button>
            ))}
          </>}
        </div>
        {sheetOpen && <FilterSheet recipes={recipes} query={q} filters={filters} close={() => navigate(-1)}
          apply={(values) => update({ values })} />}
      </> : (
        <section className="pixel panel explore-desktop">
          <div className="row">
            {search}{sorting}
            <button type="button" className="btn white filters-toggle" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
              Filters{active ? ` (${active})` : ''}
            </button>
          </div>
          <Tags tags={filters.tags} change={change} />
          {showFilters && <FilterOptions value={filters} change={change} />}
          {(choices.length > 0 || q) && (
            <div className="row between" style={{ marginTop: 10 }}>
              {results}
              <button className="btn sm white" onClick={reset}>Clear</button>
            </div>
          )}
        </section>
      )}
      {list.length ? (
        <div className="grid">{list.map((r) => <RecipeCard key={r.id} recipe={r} />)}</div>
      ) : (
        <div className="empty pixel">
          <Sprite name="search" size={70} />
          <p>No recipes match that yet.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn white" onClick={reset}>{q ? (choices.length ? 'Clear all' : 'Clear search') : 'Clear filters'}</button>
            <Link to="/add" className="btn">Share one</Link>
          </div>
        </div>
      )}
    </div>
  );
}
