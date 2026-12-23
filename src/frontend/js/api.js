const API_BASE = '/api';

const api = {
  getToken() {
    return localStorage.getItem('launchpad_token');
  },
  setToken(token) {
    localStorage.setItem('launchpad_token', token);
  },
  clearToken() {
    localStorage.removeItem('launchpad_token');
    localStorage.removeItem('launchpad_user');
  },
  getUser() {
    const raw = localStorage.getItem('launchpad_user');
    return raw ? JSON.parse(raw) : null;
  },
  setUser(user) {
    localStorage.setItem('launchpad_user', JSON.stringify(user));
  },
  async request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    const token = this.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && path !== '/auth/login' && path !== '/auth/register') {
        this.clearToken();
        window.location.reload();
      }
      throw new Error(data.error || `Request failed with status ${res.status}`);
    }
    return data;
  },
  get(path) {
    return this.request(path, { method: 'GET' });
  },
  post(path, body) {
    return this.request(path, { method: 'POST', body: JSON.stringify(body) });
  },
  put(path, body) {
    return this.request(path, { method: 'PUT', body: JSON.stringify(body) });
  },
  delete(path) {
    return this.request(path, { method: 'DELETE' });
  },
};
