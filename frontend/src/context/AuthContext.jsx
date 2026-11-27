import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { setAuthHandlers } from '../services/api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try { const { data } = await api.get('/auth/me'); setUser(data.data.user); }
    catch { setUser(null); }
  }, []);

  useEffect(() => {
    setAuthHandlers(() => setUser(null));
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const value = useMemo(() => ({
    user, loading, refresh,
    /** Returns { mfaToken } when a 2FA code is still needed, otherwise null. */
    async login(email, password) {
      const { data } = await api.post('/auth/login', { email, password });
      if (data.data.mfaRequired) return { mfaToken: data.data.mfaToken };
      setUser(data.data.user);
      return null;
    },
    async login2fa(mfaToken, code) { const { data } = await api.post('/auth/login/2fa', { mfaToken, code }); setUser(data.data.user); },
    async register(name, email, password) { const { data } = await api.post('/auth/register', { name, email, password }); setUser(data.data.user); return data.data; },
    async logout() { await api.post('/auth/logout').catch(() => {}); setUser(null); },
    async logoutAll() { await api.post('/auth/logout-all'); setUser(null); },
  }), [user, loading, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
