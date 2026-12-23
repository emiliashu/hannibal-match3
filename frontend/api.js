const API = window.API_URL || 'http://localhost:4000/api';

let accessToken = localStorage.getItem('access') || '';
let refreshToken = localStorage.getItem('refresh') || '';

export function setTokens(a, r) {
  accessToken = a || '';
  refreshToken = r || '';
  localStorage.setItem('access', accessToken);
  localStorage.setItem('refresh', refreshToken);
}

export async function req(path, opts = {}, retry = true) {
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
    }
  });

  if (res.status === 401 && retry && refreshToken) {
    const r = await fetch(API + '/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken })
    });
    if (r.ok) {
      const d = await r.json();
      setTokens(d.accessToken, d.refreshToken);
      return req(path, opts, false);
    }
  }

  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}