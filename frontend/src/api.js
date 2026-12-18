const TOKEN_KEY = 'learnhub_token';

// API paths are always same-origin relative paths under /api. Restricting them to
// a conservative character set and rejecting dot-segments / protocol-relative
// forms prevents the client request helper from being pointed at another host.
const SAFE_API_PATH = /^\/[A-Za-z0-9_\-./?=&%+]*$/;

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage may be unavailable (private mode); the session simply won't persist.
  }
}

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function normalizeApiPath(path) {
  const value = typeof path === 'string' ? path : '';
  if (!SAFE_API_PATH.test(value) || value.startsWith('//') || value.includes('..')) {
    throw new ApiError(0, 'INVALID_PATH', 'Invalid API path');
  }
  return value;
}

export async function api(path, { method = 'GET', body, token = getToken() } = {}) {
  const safePath = normalizeApiPath(path);
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`/api${safePath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server. Please try again.');
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const err = data && data.error ? data.error : {};
    throw new ApiError(res.status, err.code || 'ERROR', err.message || `Request failed (${res.status})`, err.details);
  }
  return data;
}
