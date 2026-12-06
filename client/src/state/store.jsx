import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ANNOUNCEMENT, APPLIANCE, CATEGORIES, CHALLENGE, HOSTELS, MEAL_TYPES, TAGS,
} from '../data/meta.js';
import { ING, applyCatalog } from '../data/ingredients.js';
import { api, setUnauthorizedHandler, tokenStore } from '../lib/api.js';

// App state, loaded from the GIKitchen API. Guests can still browse and keep a pantry on this device;
// everything else needs an account.

const GUEST_KEY = 'gikitchen:guest';
const GUEST_DEFAULT = { pantry: ['egg', 'noodles', 'bread', 'tea', 'milk', 'sugar', 'salt'], appliances: ['kettle'] };
const NO_ONE = { id: '', name: 'Former member', handle: 'someone', sprite: 'chefhat', colour: '#e6dccb' };

function loadGuest() {
  try {
    localStorage.removeItem('gikitchen:v1'); // old prototype data, no longer used
    const raw = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return GUEST_DEFAULT;
    return {
      pantry: Array.isArray(raw.pantry) ? raw.pantry.filter((id) => ING[id]) : GUEST_DEFAULT.pantry,
      appliances: Array.isArray(raw.appliances) ? raw.appliances.filter((id) => APPLIANCE[id]) : GUEST_DEFAULT.appliances,
    };
  } catch {
    return GUEST_DEFAULT;
  }
}

const LISTS = { TAGS, MEAL_TYPES, HOSTELS, CATEGORIES, CHALLENGE, ANNOUNCEMENT };

const toggleIn = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState(null);
  const [guest, setGuest] = useState(loadGuest);
  const [toast, setToast] = useState(null);
  const reqId = useRef(0);
  const hasData = useRef(false);
  const timers = useRef({});

  const notify = useCallback((msg, sprite = 'sparkle', kind = 'info') => {
    const id = Date.now() + Math.random();
    setToast({ msg, sprite, kind, id });
    setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), kind === 'error' ? 4500 : 2600);
  }, []);

  const refresh = useCallback(async ({ initial = false } = {}) => {
    const mine = ++reqId.current;
    if (initial) setStatus('loading');
    try {
      // On first load, give a server that's still starting a few seconds before showing an error.
      let next;
      for (let attempt = 0; ; attempt++) {
        try {
          next = await api('/bootstrap');
          break;
        } catch (err) {
          const retryable = !err.status || err.status >= 500;
          if (!initial || !retryable || attempt >= 4 || mine !== reqId.current) throw err;
          await new Promise((r) => setTimeout(r, 1200));
        }
      }
      if (mine !== reqId.current) return;
      applyCatalog(next.catalog, LISTS);
      hasData.current = true;
      setData(next);
      setStatus('ready');
    } catch (err) {
      if (mine !== reqId.current) return;
      if (initial || !hasData.current) { setLoadError(err.message); setStatus('error'); } else notify(err.message, 'tomato', 'error');
    }
  }, [notify]);

  // First load, and a fresh guest view whenever a session expires.
  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      tokenStore.set(null);
      notify(msg || 'Please log in again.', 'tomato', 'error');
      refresh();
    });
    refresh({ initial: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Guest pantry lives on this device.
  useEffect(() => {
    try { localStorage.setItem(GUEST_KEY, JSON.stringify(guest)); } catch { /* storage blocked: keep in memory */ }
  }, [guest]);

  const me = data?.me || null;
  const mine = data?.mine;

  const patchMine = useCallback((fn) => setData((d) => (d?.mine ? { ...d, mine: { ...d.mine, ...fn(d.mine) } } : d)), []);

  /** Debounced save so quick taps turn into one request. */
  const saveLater = useCallback((key, fn, delay = 450) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(async () => {
      try { await fn(); } catch (err) { notify(`${err.message} Your change wasn't saved.`, 'tomato', 'error'); refresh(); }
    }, delay);
  }, [notify, refresh]);

  /** Returns true if signed in; otherwise explains why and sends the user to the login page. */
  const requireLogin = useCallback((why = 'do that') => {
    if (me) return true;
    notify(`Log in to ${why}`, 'chefhat');
    const here = window.location.hash.replace(/^#/, '') || '/';
    window.location.hash = `#/login?next=${encodeURIComponent(here)}`;
    return false;
  }, [me, notify]);

  const actions = useMemo(() => {
    const setPantry = (ids) => {
      if (!me) return setGuest((g) => ({ ...g, pantry: ids }));
      patchMine(() => ({ pantry: ids }));
      saveLater('pantry', () => api('/me/pantry', { method: 'PUT', body: { items: ids } }));
    };
    const setAppliances = (ids) => {
      const clean = ids.filter((id) => id !== 'none');
      if (!me) return setGuest((g) => ({ ...g, appliances: clean }));
      patchMine(() => ({ appliances: clean }));
      saveLater('appliances', () => api('/me/appliances', { method: 'PUT', body: { items: clean } }));
    };
    const currentPantry = () => (me ? mine?.pantry || [] : guest.pantry);
    const currentAppliances = () => (me ? mine?.appliances || [] : guest.appliances);

    return {
      refresh,
      requireLogin,
      setPantry,
      togglePantry: (id) => setPantry(toggleIn(currentPantry(), id)),
      toggleAppliance: (id) => setAppliances(toggleIn(currentAppliances(), id)),

      toggleFav: async (id) => {
        if (!requireLogin('save favourites')) return;
        const on = mine.favourites.includes(id);
        patchMine((m) => ({ favourites: on ? m.favourites.filter((x) => x !== id) : [...m.favourites, id] }));
        notify(on ? 'Removed from favourites' : 'Saved to favourites', 'heart');
        try {
          await api(`/me/favourites/${encodeURIComponent(id)}`, { method: on ? 'DELETE' : 'PUT' });
        } catch (err) {
          patchMine((m) => ({ favourites: on ? [...m.favourites, id] : m.favourites.filter((x) => x !== id) }));
          notify(err.message, 'tomato', 'error');
        }
      },

      setNote: (id, text) => {
        if (!me) return;
        patchMine((m) => ({ notes: { ...m.notes, [id]: text } }));
        saveLater(`note:${id}`, () => api(`/me/notes/${encodeURIComponent(id)}`, { method: 'PUT', body: { text } }), 700);
      },

      addReview: async (recipeId, review) => {
        const res = await api(`/recipes/${encodeURIComponent(recipeId)}/reviews`, { method: 'POST', body: review });
        await refresh();
        return res;
      },
      deleteReview: async (id) => { await api(`/recipes/reviews/${id}`, { method: 'DELETE' }); await refresh(); },
      deleteQuestion: async (id) => { await api(`/recipes/questions/${id}`, { method: 'DELETE' }); await refresh(); },
      deleteAnswer: async (id) => { await api(`/recipes/answers/${id}`, { method: 'DELETE' }); await refresh(); },

      /** Add an ingredient that isn't listed yet. Returns it once the catalog has reloaded. */
      addIngredient: async (fields) => {
        const { ingredient } = await api('/catalog/ingredients', { method: 'POST', body: fields });
        await refresh();
        return ING[ingredient.id] || ingredient;
      },
      /** Moderator/admin calls that change shared data, followed by a reload. */
      staff: async (path, opts) => {
        const res = await api(path, opts);
        await refresh();
        return res;
      },
      addQuestion: async (recipeId, text) => {
        await api(`/recipes/${encodeURIComponent(recipeId)}/questions`, { method: 'POST', body: { text } });
        await refresh();
      },
      addAnswer: async (questionId, text) => {
        await api(`/recipes/questions/${questionId}/answers`, { method: 'POST', body: { text } });
        await refresh();
      },
      updateRecipe: async (id, recipe) => {
        const { recipe: saved } = await api(`/recipes/${encodeURIComponent(id)}`, { method: 'PUT', body: recipe });
        await refresh();
        return saved;
      },
      submitRecipe: async (recipe) => {
        const { recipe: saved } = await api('/recipes', { method: 'POST', body: recipe });
        await refresh();
        return saved;
      },
      deleteRecipe: async (id) => {
        await api(`/recipes/${encodeURIComponent(id)}`, { method: 'DELETE' });
        await refresh();
      },
      moderate: async (id, status, reason = '') => {
        await api(`/recipes/${encodeURIComponent(id)}/moderation`, { method: 'PATCH', body: { status, reason } });
        await refresh();
      },
      report: async (rep) => {
        await api('/reports', { method: 'POST', body: rep });
        patchMine((m) => ({ reportCount: (m.reportCount || 0) + 1 }));
      },
      resolveReport: async (id, action) => {
        await api(`/reports/${id}`, { method: 'PATCH', body: { action } });
        await refresh();
      },

      login: async (email, password) => {
        const { token, user } = await api('/auth/login', { method: 'POST', body: { email, password }, auth: false });
        tokenStore.set(token);
        await refresh();
        return user;
      },
      signup: async (form) => {
        const { token, user } = await api('/auth/signup', {
          method: 'POST', auth: false, body: { ...form, pantry: guest.pantry, appliances: guest.appliances },
        });
        tokenStore.set(token);
        await refresh();
        return user;
      },
      logout: async () => {
        Object.values(timers.current).forEach(clearTimeout);
        tokenStore.set(null);
        await refresh();
      },
      changePassword: async (current, next) => {
        await api('/auth/password', { method: 'PATCH', body: { current, next } });
      },
      deleteAccount: async (password) => {
        await api('/auth/me', { method: 'DELETE', body: { password } });
        Object.values(timers.current).forEach(clearTimeout);
        tokenStore.set(null);
        await refresh();
      },
      updateProfile: async (patch) => {
        const { user } = await api('/auth/me', { method: 'PATCH', body: patch });
        setData((d) => ({ ...d, me: user, users: { ...d.users, [user.id]: { ...d.users[user.id], ...user } } }));
        return user;
      },
    };
  }, [me, mine, guest, patchMine, saveLater, refresh, requireLogin, notify]);

  const derived = useMemo(() => {
    const all = data?.recipes || [];
    const recipes = all.filter((r) => r.status === 'approved');
    const users = data?.users || {};
    const userOf = (id) => users[id] || NO_ONE;
    const reviews = data?.reviews || [];
    const pantry = me ? mine?.pantry || [] : guest.pantry;
    const appliances = me ? mine?.appliances || [] : guest.appliances;
    const madeIt = mine?.madeIt || [];
    const submitted = me ? all.filter((r) => r.author === me.id) : [];
    const isMod = me?.role === 'moderator' || me?.role === 'admin';
    const queue = isMod ? all.filter((r) => r.status === 'pending') : [];
    const byId = Object.fromEntries(all.map((r) => [r.id, r]));
    const badges = {
      first: madeIt.length > 0,
      kettle: madeIt.filter((id) => byId[id]?.tags.includes(CHALLENGE.tag)).length >= 3,
      sharer: submitted.some((r) => r.status === 'approved'),
      critic: me ? reviews.filter((r) => r.user === me.id).length >= 3 : false,
      scout: (mine?.reportCount || 0) > 0,
      night: madeIt.some((id) => byId[id]?.tags.includes('late-night')),
    };
    return {
      me,
      isMod,
      isAdmin: me?.role === 'admin',
      catalog: data?.catalog,
      users,
      userOf,
      allRecipes: all,
      recipes,
      reviews,
      questions: data?.questions || [],
      reports: data?.reports || [],
      pantry,
      appliances,
      favourites: mine?.favourites || [],
      notes: mine?.notes || {},
      madeIt,
      submitted,
      queue,
      badges,
      pantrySet: new Set(pantry),
      applianceSet: new Set(appliances),
    };
  }, [data, me, mine, guest]);

  const value = { status, loadError, ...derived, ...actions, notify, toast };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
