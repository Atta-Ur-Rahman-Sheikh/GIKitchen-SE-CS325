import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ANNOUNCEMENT, APPLIANCE, CATEGORIES, CHALLENGE, HOSTELS, MEAL_TYPES, TAGS,
} from '../data/meta.js';
import { ING, applyCatalog } from '../data/ingredients.js';
import { api, setUnauthorizedHandler, tokenStore } from '../lib/api.js';
import { checkDevice, disablePush } from '../lib/push.js';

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
  const navigate = useNavigate();
  const pendingFavourites = useRef(new Set());
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState(null);
  const [guest, setGuest] = useState(loadGuest);
  const [toast, setToast] = useState(null);
  const reqId = useRef(0);
  const hasData = useRef(false);
  const pending = useRef(new Map());
  const saving = useRef(new Map());
  const flush = useCallback(async () => {
    for (const task of pending.current.values()) task.run();
    await Promise.all(saving.current.values());
  }, []);

  useEffect(() => {
    const onHide = () => { if (document.hidden) flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [flush]);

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
          if (mine !== reqId.current) return;
          next = await api('/bootstrap', { timeout: initial ? 6500 + attempt * 1500 : 20000 });
          break;
        } catch (err) {
          const retryable = !err.status || err.status === 408 || err.status >= 500;
          if (!initial || !retryable || attempt >= 2 || mine !== reqId.current || !navigator.onLine) throw err;
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
      if (mine !== reqId.current) return;
      if (next.me && (pending.current.size || saving.current.size)) {
        await flush();
        if (mine !== reqId.current) return;
        next = await api('/bootstrap');
        if (mine !== reqId.current) return;
      }
      applyCatalog(next.catalog, LISTS);
      hasData.current = true;
      setData(next);
      setStatus('ready');
    } catch (err) {
      if (mine !== reqId.current) return;
      if (initial || !hasData.current) { setLoadError(err.message); setStatus('error'); } else notify(err.message, 'warning', 'error');
    }
  }, [notify, flush]);

  const endSession = useCallback(({ unsubscribed = false } = {}) => {
    if (!unsubscribed) void disablePush({ localOnly: true }).catch(() => {});
    tokenStore.set(null);
    setData(null);
    setToast(null);
    hasData.current = false;
    return refresh({ initial: true });
  }, [refresh]);

  // First load, and a fresh guest view whenever a session expires.
  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      endSession();
      notify(msg || 'Please log in again.', 'warning', 'error');
    });
    const start = setTimeout(() => refresh({ initial: true }), 0);
    return () => clearTimeout(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status !== 'error') return;
    const recover = () => {
      if (navigator.onLine && !document.hidden) refresh({ initial: true });
    };
    window.addEventListener('online', recover);
    document.addEventListener('visibilitychange', recover);
    return () => {
      window.removeEventListener('online', recover);
      document.removeEventListener('visibilitychange', recover);
    };
  }, [status, refresh]);

  // Guest pantry lives on this device.
  useEffect(() => {
    try { localStorage.setItem(GUEST_KEY, JSON.stringify(guest)); } catch { /* storage blocked: keep in memory */ }
  }, [guest]);

  const me = data?.me || null;
  const mine = data?.mine;
  useEffect(() => {
    if (status === 'ready') checkDevice(me?.id).catch(() => {});
  }, [status, me?.id]);

  const patchMine = useCallback((fn) => setData((d) => (d?.mine ? { ...d, mine: { ...d.mine, ...fn(d.mine) } } : d)), []);

  /** Debounced save so quick taps turn into one request. */
  const saveLater = useCallback((key, fn, delay = 450) => {
    const token = tokenStore.get();
    clearTimeout(pending.current.get(key)?.timer);
    const run = () => {
      clearTimeout(pending.current.get(key)?.timer);
      pending.current.delete(key);
      const previous = saving.current.get(key);
      const save = async () => {
        if (previous) await previous;
        if (token !== tokenStore.get()) return;
        try {
          await fn();
        } catch (err) {
          if (token !== tokenStore.get()) return;
          notify(`${err.message} Your change wasn't saved.`, 'warning', 'error');
          refresh();
        }
      };
      const request = save().finally(() => {
        if (saving.current.get(key) === request) saving.current.delete(key);
      });
      saving.current.set(key, request);
    };
    pending.current.set(key, { timer: setTimeout(run, delay), run });
  }, [notify, refresh]);

  /** Returns true if signed in; otherwise explains why and sends the user to the login page. */
  const requireLogin = useCallback((why = 'do that', returnTo) => {
    if (me) return true;
    const here = window.location.hash.replace(/^#/, '') || '/';
    navigate(`/login?next=${encodeURIComponent(returnTo || here)}`, { state: { loginReason: why } });
    return false;
  }, [me, navigate]);

  const actions = useMemo(() => {
    const setPantry = (ids) => {
      if (!me) return setGuest((g) => ({ ...g, pantry: ids }));
      patchMine(() => ({ pantry: ids }));
      saveLater('pantry', () => api('/me/pantry', { method: 'PUT', keepalive: true, body: { items: ids } }));
    };
    const setAppliances = (ids) => {
      const clean = ids.filter((id) => id !== 'none');
      if (!me) return setGuest((g) => ({ ...g, appliances: clean }));
      patchMine(() => ({ appliances: clean }));
      saveLater('appliances', () => api('/me/appliances', { method: 'PUT', keepalive: true, body: { items: clean } }));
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
        if (!requireLogin('save favourites') || pendingFavourites.current.has(id)) return false;
        pendingFavourites.current.add(id);
        const on = mine.favourites.includes(id);
        patchMine((m) => ({ favourites: on ? m.favourites.filter((x) => x !== id) : [...m.favourites, id] }));
        try {
          await api(`/me/favourites/${encodeURIComponent(id)}`, { method: on ? 'DELETE' : 'PUT' });
          if (on) notify('Removed from favourites', 'heart');
          return !on;
        } catch (err) {
          patchMine((m) => ({ favourites: on ? [...m.favourites, id] : m.favourites.filter((x) => x !== id) }));
          notify(err.message, 'warning', 'error');
          return false;
        } finally {
          pendingFavourites.current.delete(id);
        }
      },

      setNote: (id, text) => {
        if (!me) return;
        patchMine((m) => ({ notes: { ...m.notes, [id]: text } }));
        saveLater(`note:${id}`, () => api(`/me/notes/${encodeURIComponent(id)}`, { method: 'PUT', keepalive: true, body: { text } }), 700);
      },

      setPostLike: async (kind, id, liked) => {
        const result = await api(`/recipes/${kind}/${id}/like`, { method: liked ? 'PUT' : 'DELETE' });
        setData((d) => d?.me?.id === me.id ? {
          ...d, [kind]: d[kind].map((post) => post.id === id
            ? { ...post, likes: result.likes, liked: result.liked } : post),
        } : d);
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
      addReviewReply: async (id, text) => {
        const { reply } = await api(`/recipes/reviews/${id}/replies`, { method: 'POST', body: { text } });
        setData((d) => d?.me?.id === me.id ? { ...d, reviews: d.reviews.map((r) =>
          r.id === id ? { ...r, replies: [...r.replies.filter((a) => a.id !== reply.id), reply] } : r) } : d);
      },
      deleteReviewReply: async (reviewId, id) => {
        await api(`/recipes/replies/${id}`, { method: 'DELETE' });
        setData((d) => d?.me?.id === me.id ? { ...d, reviews: d.reviews.map((r) =>
          r.id === reviewId ? { ...r, replies: r.replies.filter((a) => a.id !== id) } : r) } : d);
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
        await refresh({ initial: true });
        return user;
      },
      signup: async (form) => {
        const { token, user } = await api('/auth/signup', {
          method: 'POST', auth: false, body: { ...form, pantry: guest.pantry, appliances: guest.appliances },
        });
        tokenStore.set(token);
        await refresh({ initial: true });
        return user;
      },
      logout: async () => {
        await flush();
        await disablePush().catch(() => {});
        await endSession({ unsubscribed: true });
      },
      changePassword: async (current, next) => {
        await api('/auth/password', { method: 'PATCH', body: { current, next } });
      },
      deleteAccount: async (password) => {
        await flush();
        await api('/auth/me', { method: 'DELETE', body: { password } });
        await endSession();
      },
      updateProfile: async (patch) => {
        const { user } = await api('/auth/me', { method: 'PATCH', body: patch });
        setData((d) => ({ ...d, me: user, users: { ...d.users, [user.id]: { ...d.users[user.id], ...user } } }));
        return user;
      },
    };
  }, [me, mine, guest, patchMine, saveLater, flush, endSession, refresh, requireLogin, notify]);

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
      openFeedback: data?.openFeedback || 0,
      pantry,
      appliances,
      favourites: mine?.favourites || [],
      notes: mine?.notes || {},
      madeIt,
      submitted,
      queue,
      pantrySet: new Set(pantry),
      applianceSet: new Set(appliances),
    };
  }, [data, me, mine, guest]);

  const value = { status, loadError, ...derived, ...actions, notify, toast };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
