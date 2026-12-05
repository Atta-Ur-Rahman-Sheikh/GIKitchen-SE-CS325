// Small fetch wrapper for the GIKitchen API. Errors always come back as ApiError with a friendly message.
const TOKEN_KEY = 'gikitchen:token';

export class ApiError extends Error {
  constructor(message, { status = 0, fields } = {}) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

export const tokenStore = {
  get() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set(t) { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ } },
};

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = auth ? tokenStore.get() : null;
  if (token) headers.authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError("Can't reach the GIKitchen server. Check your connection and try again.");
  }
  let data = null;
  try { data = await res.json(); } catch { /* empty or non-JSON body */ }

  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized(data?.error);
    const fallback = res.status >= 500
      ? (data ? 'The server had a problem. Please try again in a moment.' : "Can't reach the GIKitchen server. Is it running?")
      : 'That didn’t work. Please try again.';
    throw new ApiError(data?.error || fallback, { status: res.status, fields: data?.fields });
  }
  return data;
}

/** True for anything that should render as a photo (uploaded file, data URL or web URL), not a sprite name. */
export const isPhoto = (v) => typeof v === 'string' && /^(data:image\/|\/uploads\/|https?:\/\/)/.test(v);
