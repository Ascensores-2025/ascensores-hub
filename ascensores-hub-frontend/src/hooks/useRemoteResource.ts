import { useEffect, useState } from 'react';

export function useRemoteResource<Q, T>(
  load: (query: Q, signal: AbortSignal) => Promise<T>,
  query: Q,
  attempt = 0,
  enabled = true,
) {
  const [result, setResult] = useState<{ query: Q; attempt: number; data: T | null; error: boolean }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void load(query, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ query, attempt, data, error: false }); },
      () => { if (!controller.signal.aborted) setResult({ query, attempt, data: null, error: true }); },
    );
    return () => controller.abort();
  }, [load, query, attempt, enabled]);
  const current = enabled && result?.query === query && result.attempt === attempt ? result : undefined;
  return { data: current?.data ?? null, error: current?.error ?? false, loading: enabled && !current };
}

// A new filter set starts on the first page before the request is sent.
export function useScopedPage(key: string): [number, (page: number) => void] {
  const [selection, setSelection] = useState({ key, page: 1 });
  if (selection.key !== key) setSelection({ key, page: 1 });
  return [selection.key === key ? selection.page : 1, (page) => setSelection({ key, page })];
}
