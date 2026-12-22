import { useEffect, useRef, useState } from 'react';
import type { Sesion } from '../types/modelosDominio';
import {
  logoutFromApi,
  recordPortalInteraction,
  resetPortalSession,
  restoreApiSession,
  sessionExpiredEvent,
} from '../api/portalRepository';

export function useSession() {
  const [session, setSession] = useState<Sesion | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const logoutPending = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const restoration = useRef<AbortController | null>(null);

  useEffect(() => {
    const expire = () => {
      restoration.current?.abort();
      setSession(null);
      if (!logoutPending.current) setLoading(false);
    };
    const restore = () => {
      restoration.current?.abort();
      const attempt = new AbortController();
      restoration.current = attempt;
      setLoading(true);
      void restoreApiSession(attempt.signal)
        .then((value) => { if (!attempt.signal.aborted) setSession(value); })
        .catch(() => { if (!attempt.signal.aborted) setSession(null); })
        .finally(() => { if (!attempt.signal.aborted) setLoading(false); });
    };
    const broadcaster = typeof BroadcastChannel === 'function' ? new BroadcastChannel('ascensoresHub.session') : null;
    channel.current = broadcaster;
    if (broadcaster) broadcaster.onmessage = ({ data }) => {
      if (data !== 'login' && data !== 'logout') return;
      resetPortalSession();
      expire();
      if (data === 'login' && !logoutPending.current) restore();
    };
    window.addEventListener(sessionExpiredEvent, expire);
    restore();
    return () => {
      restoration.current?.abort();
      window.removeEventListener(sessionExpiredEvent, expire);
      broadcaster?.close();
      channel.current = null;
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    let lastInteraction = -Infinity;
    const record = (event: Event) => {
      const now = performance.now();
      if (!event.isTrusted || now - lastInteraction < 60_000) return;
      lastInteraction = now;
      void recordPortalInteraction(controller.signal).catch(() => undefined);
    };
    window.addEventListener('pointerdown', record);
    window.addEventListener('keydown', record);
    return () => {
      controller.abort();
      window.removeEventListener('pointerdown', record);
      window.removeEventListener('keydown', record);
    };
  }, [session]);

  return {
    session,
    loading,
    logoutFailed,
    login: (value: Sesion) => {
      restoration.current?.abort();
      setSession(value);
      channel.current?.postMessage('login');
    },
    logout: async () => {
      if (logoutPending.current) return;
      logoutPending.current = true;
      restoration.current?.abort();
      setSession(null);
      setLogoutFailed(false);
      setLoading(true);
      try {
        await logoutFromApi();
        channel.current?.postMessage('logout');
      } catch {
        setLogoutFailed(true);
      } finally {
        logoutPending.current = false;
        setLoading(false);
      }
    },
  };
}
