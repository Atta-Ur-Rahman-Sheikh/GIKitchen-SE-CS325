import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { RECIPES, SEED_QUESTIONS, SEED_REVIEWS } from '../data/recipes.js';
import { CHALLENGE } from '../data/meta.js';

// Front-end only store, saved to localStorage. In the real system each of these
// becomes a REST endpoint on the Express API (see README).

const KEY = 'gikitchen:v1';
const DEFAULT = {
  pantry: ['egg', 'noodles', 'bread', 'tea', 'milk', 'sugar', 'salt'],
  appliances: ['kettle'],
  favourites: ['rice-cooker-pulao'],
  notes: {},
  reviews: [],
  questions: [],
  answers: {}, // questionId -> [{user,text,date}]
  submitted: [], // recipes the user created; status: pending | approved | rejected
  madeIt: [],
  reports: [],
};

function load() {
  try {
    return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return DEFAULT;
  }
}

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [s, setS] = useState(load);
  const [toast, setToast] = useState(null);

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);

  const notify = useCallback((msg, sprite = 'sparkle') => {
    setToast({ msg, sprite, id: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.id >= 2400 ? null : t)), 2600);
  }, []);

  const update = useCallback((fn) => setS((prev) => ({ ...prev, ...fn(prev) })), []);
  const toggleIn = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const actions = useMemo(() => ({
    togglePantry: (id) => update((p) => ({ pantry: toggleIn(p.pantry, id) })),
    setPantry: (ids) => update(() => ({ pantry: ids })),
    toggleAppliance: (id) => update((p) => ({ appliances: toggleIn(p.appliances, id) })),
    toggleFav: (id) => update((p) => ({ favourites: toggleIn(p.favourites, id) })),
    setNote: (id, text) => update((p) => ({ notes: { ...p.notes, [id]: text } })),
    addReview: (r) => update((p) => ({
      reviews: [{ ...r, id: `u${Date.now()}`, user: 'me', date: new Date().toISOString().slice(0, 10) }, ...p.reviews],
      madeIt: r.madeIt && !p.madeIt.includes(r.recipe) ? [...p.madeIt, r.recipe] : p.madeIt,
    })),
    addQuestion: (recipe, text) => update((p) => ({
      questions: [{ id: `uq${Date.now()}`, recipe, user: 'me', text, date: new Date().toISOString().slice(0, 10), answers: [] }, ...p.questions],
    })),
    addAnswer: (qid, text) => update((p) => ({
      answers: { ...p.answers, [qid]: [...(p.answers[qid] || []), { user: 'me', text, date: new Date().toISOString().slice(0, 10) }] },
    })),
    submitRecipe: (r) => update((p) => ({
      submitted: [{ ...r, author: 'me', status: 'pending', created: new Date().toISOString().slice(0, 10) }, ...p.submitted],
    })),
    moderate: (id, status, reason = '') => update((p) => ({
      submitted: p.submitted.map((r) => (r.id === id ? { ...r, status, reason } : r)),
    })),
    report: (rep) => update((p) => ({ reports: [{ ...rep, date: new Date().toISOString().slice(0, 10) }, ...p.reports] })),
    reset: () => setS(DEFAULT),
  }), [update]);

  const derived = useMemo(() => {
    const recipes = [...RECIPES, ...s.submitted.filter((r) => r.status === 'approved')];
    const reviews = [...s.reviews, ...SEED_REVIEWS];
    const questions = [...s.questions, ...SEED_QUESTIONS].map((q) => ({
      ...q, answers: [...q.answers, ...(s.answers[q.id] || [])],
    }));
    const myReviews = s.reviews.length;
    const kettleMade = s.madeIt.filter((id) => recipes.find((r) => r.id === id)?.tags.includes(CHALLENGE.tag)).length;
    const lateMade = s.madeIt.some((id) => recipes.find((r) => r.id === id)?.tags.includes('late-night'));
    const badges = {
      first: s.madeIt.length > 0,
      kettle: kettleMade >= 3,
      sharer: s.submitted.some((r) => r.status === 'approved'),
      critic: myReviews >= 3,
      scout: s.reports.length > 0,
      night: lateMade,
    };
    return { recipes, reviews, questions, badges, kettleMade };
  }, [s]);

  const value = { ...s, ...derived, ...actions, pantrySet: new Set(s.pantry), applianceSet: new Set(s.appliances), notify, toast };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
