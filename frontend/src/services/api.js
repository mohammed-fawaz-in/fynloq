import axios from 'axios';

// Same-origin: "/api" is proxied to the backend in dev and rewritten to the serverless function on Vercel.
// The session lives in an httpOnly cookie that JavaScript cannot read, so there is no token to store or leak here.
const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 35000,
  headers: { 'X-Requested-With': 'fynloq' },
});

let onUnauthorized = () => {};
export const setAuthHandlers = (unauth) => { onUnauthorized = unauth; };

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const code = err.response?.data?.error?.code;
    if (err.response?.status === 401 && !['BAD_CREDENTIALS', 'BAD_CODE', 'MFA_EXPIRED'].includes(code)) onUnauthorized();
    return Promise.reject(err);
  },
);

export const errMsg = (e, fallback = 'Something went wrong. Please try again.') => {
  if (!e.response) return 'Cannot reach the server. Check your connection.';
  const d = e.response.data?.error;
  if (d?.details?.length) return d.details.map((x) => x.message).join('. ');
  return d?.message || fallback;
};

export default api;
