const API = window.API_URL || '/api';

let refreshPending = null;

export function setTokens(a, r) {
  localStorage.setItem('access', a || '');
  localStorage.setItem('refresh', r || '');
}

export async function req(path, opts = {}, retry = true) {
  const accessToken = localStorage.getItem('access');
  const res = await apiFetch(path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
    }
  });

  if (res.status === 401 && retry && !['/auth/login', '/auth/register'].includes(path)) {
    const storedAccess = localStorage.getItem('access');
    const refreshToken = localStorage.getItem('refresh');
    if ((storedAccess && storedAccess !== accessToken) ||
        (refreshToken && await refreshTokens(refreshToken))) {
      return req(path, opts, false);
    }
  }

  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function refreshTokens(token) {
  if (!refreshPending) {
    refreshPending = (async () => {
      const response = await apiFetch('/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: token })
      });
      if (localStorage.getItem('refresh') !== token) {
        return Boolean(localStorage.getItem('access'));
      }
      if (!response.ok) return false;
      const data = await response.json();
      setTokens(data.accessToken, data.refreshToken);
      return true;
    })().finally(() => { refreshPending = null; });
  }
  return refreshPending;
}

async function apiFetch(path, options) {
  try {
    return await fetch(API + path, options);
  } catch {
    throw new Error('network unavailable');
  }
}
