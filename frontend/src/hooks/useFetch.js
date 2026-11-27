import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../services/api.js';

/** GET helper: returns { data, loading, error, reload }. Re-fetches when url changes. */
export default function useFetch(url) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const load = useCallback(async () => {
    if (!url) return;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const { data } = await api.get(url);
      setState({ data: data.data, loading: false, error: '' });
    } catch (e) {
      setState({ data: null, loading: false, error: errMsg(e) });
    }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  // Reload when a transaction is added/edited from anywhere (e.g. the floating + button)
  useEffect(() => {
    const h = () => load();
    window.addEventListener('fynloq:changed', h);
    return () => window.removeEventListener('fynloq:changed', h);
  }, [load]);
  return { ...state, reload: load };
}
