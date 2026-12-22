import { useCallback, useEffect, useState } from 'react';
import { portalRepository, type FilterMetadata } from '../api/portalRepository';
import type { Sesion } from '../types/modelosDominio';

export function useFilterMetadata(view: string, session: Sesion, selectedClientId?: string, { clientsOnly = false, enabled = true } = {}) {
  const clientId = session.rol === 'Cliente' ? Number(session.idCliente) : selectedClientId ? Number(selectedClientId) : undefined;
  const key = `${view}:${clientId ?? 'all'}:${clientsOnly}`;
  const [result, setResult] = useState<{ key: string; metadata: FilterMetadata } | null>(null);
  const [failure, setFailure] = useState<{ key: string; error: Error } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setFailure(null);
    void portalRepository.obtenerFiltros(view, clientId, clientsOnly)
      .then((value) => { if (active) setResult({ key, metadata: value }); })
      .catch((reason: unknown) => { if (active) setFailure({ key, error: reason instanceof Error ? reason : new Error(String(reason)) }); });
    return () => { active = false; };
  }, [key, view, clientId, attempt, clientsOnly, enabled]);
  const metadata = result?.key === key ? result.metadata : null;
  const error = failure?.key === key ? failure.error : null;
  return { metadata, loading: enabled && !metadata && !error, error, retry };
}
