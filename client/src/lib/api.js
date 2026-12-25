// Small fetch wrapper for the GIKitchen API. Errors always come back as ApiError with a friendly message.
const TOKEN_KEY = 'gikitchen:token';

export class ApiError extends Error {
  constructor(message, { status = 0, fields } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields || {};
  }
}

// Allow this tab to sign in even when browser storage is unavailable.
let sessionToken;
export const tokenStore = {
  get() {
    if (sessionToken !== undefined) return sessionToken;
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
      sessionToken = undefined;
    } catch {
      sessionToken = token;
    }
  },
};

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export async function api(path, { method = 'GET', body, auth = true, keepalive = false, timeout } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = auth ? tokenStore.get() : null;
  if (token) headers.authorization = `Bearer ${token}`;

  const payload = body === undefined ? undefined : JSON.stringify(body);
  const controller = new AbortController();
  // Allow extra time for photo uploads on mobile connections.
  const timer = setTimeout(() => controller.abort(), timeout ?? (payload?.length > 100000 ? 90000 : 20000));
  let res, data = null;
  try {
    res = await fetch(`/api${path}`, { method, headers, keepalive, body: payload, signal: controller.signal });
    if (res.status !== 204) {
      const text = await res.text();
      try { data = JSON.parse(text); } catch { /* handled below */ }
    }
  } catch {
    if (controller.signal.aborted) {
      throw new ApiError(method === 'GET' ? 'Loading took too long. Check your connection and try again.'
        : 'The server took too long to respond. Check whether your changes were saved before retrying.', { status: 408 });
    }
    throw new ApiError("Can't reach GIKitchen. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    if (res.status === 401 && token && token === tokenStore.get()) onUnauthorized(data?.error);
    const fallback = res.status === 429 ? 'Too many requests. Wait a moment and try again.'
      : res.status >= 500
      ? (data ? 'The server had a problem. Please try again in a moment.' : "GIKitchen is temporarily unavailable. Please try again shortly.")
      : 'That didn’t work. Please try again.';
    throw new ApiError(data?.error || fallback, { status: res.status, fields: data?.fields });
  }
  if (data === null && res.status !== 204) throw new ApiError('Unexpected response. Please try again.');
  return data;
}

/** True for anything that should render as a photo (uploaded file, data URL or web URL), not a sprite name. */
export const isPhoto = (v) => typeof v === 'string' && /^(data:image\/|\/(?:api\/photos|uploads)\/|https?:\/\/)/.test(v);
