/* Thin fetch wrapper around the HostelHub REST API. */
const TOKEN_KEY = 'hm_token';
const USER_KEY = 'hm_user';

export const auth = {
  get token() { return localStorage.getItem(TOKEN_KEY); },
  get user() { return localStorage.getItem(USER_KEY) || 'admin'; },
  set(token: string, user: string) { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, user); },
  clear() { localStorage.removeItem(TOKEN_KEY); },
};

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; public?: boolean } = {}): Promise<T> {
  const res = await fetch('/api' + path, {
    method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(opts.public ? {} : { Authorization: 'Bearer ' + auth.token }) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !opts.public && path !== '/login') {
    auth.clear();
    onUnauthorized();
    throw new Error('Please sign in again');
  }
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data as T;
}

export const post = <T = any>(p: string, body: unknown = {}) => api<T>(p, { method: 'POST', body });
export const put = <T = any>(p: string, body: unknown = {}) => api<T>(p, { method: 'PUT', body });
export const del = <T = any>(p: string) => api<T>(p, { method: 'DELETE' });

/** Builds a query string, adding hostel_id when a hostel is selected. */
export function qs(params: Record<string, unknown> = {}, hostelId?: string) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) p.set(k, String(v));
  if (hostelId && !p.has('hostel_id')) p.set('hostel_id', hostelId);
  const s = p.toString();
  return s ? '?' + s : '';
}
