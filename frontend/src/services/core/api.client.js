import axios from 'axios';

const API_HOST = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3777';

/**
 * Attach the JWT to every request, and on a rejected token (401) clear the
 * session and send the user to /auth. Login/register calls are skipped so the
 * Auth page can show its own error.
 */
const withAuth = instance => {
  instance.interceptors.request.use(config => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    // Never reuse a saved copy of an API answer: it may belong to another user
    // (the host told browsers to keep everything for 30 days).
    config.headers['Cache-Control'] = 'no-cache';
    return config;
  });

  instance.interceptors.response.use(
    response => response,
    error => {
      const url = error.config?.url ?? '';
      const isAuthCall = url.includes('auth/login') || url.includes('auth/register');

      if (error.response?.status === 401 && !isAuthCall) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.assign('/auth');
      }
      return Promise.reject(error);
    },
  );

  return instance;
};

/**
 * Named export: base URL is the server host, so paths include `/api`
 * (e.g. `apiClient.get('/api/questions')`). Used by question/answer/auth services.
 */
export const apiClient = withAuth(
  axios.create({
    baseURL: API_HOST,
    timeout: 10000,
    headers: { 'Content-Type': 'application/json' },
  }),
);

/**
 * Default export: base URL already ends in `/api`, so paths omit it
 * (e.g. `api.get('/questions')`). Used by forum and rag services.
 */
const api = withAuth(axios.create({ baseURL: `${API_HOST}/api` }));

export default api;
