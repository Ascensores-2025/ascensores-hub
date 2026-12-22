import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { useLocation } from 'react-router-dom';
import { clearFilterMetadataCache } from '../api/portalRepository';

const ViewStateContext = createContext<Map<string, unknown> | null>(null);

// One cache per signed-in user. Only view preferences are retained, not fetched records.
export function ViewStateProvider({ children }: { children: ReactNode }) {
  const cache = useRef(new Map<string, unknown>());
  useEffect(() => () => clearFilterMetadataCache(), []);
  return <ViewStateContext.Provider value={cache.current}>{children}</ViewStateContext.Provider>;
}

export function useViewState<T>(
  name: string,
  initial: T | (() => T),
  scope?: string,
): [T, Dispatch<SetStateAction<T>>, boolean] {
  const sharedCache = useContext(ViewStateContext);
  const fallback = useRef(new Map<string, unknown>());
  const cache = sharedCache ?? fallback.current;
  const { pathname } = useLocation();
  const key = `${scope ?? pathname}:${name}`;
  const restored = useRef(cache.has(key));
  const [value, setValue] = useState<T>(() => {
    if (cache.has(key)) return cache.get(key) as T;
    const next = typeof initial === 'function' ? (initial as () => T)() : initial;
    cache.set(key, next);
    return next;
  });
  const update = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      // Update the cache with the setter so a quick navigation cannot lose the last change.
      const previous = cache.get(key) as T;
      const resolved = typeof next === 'function' ? (next as (value: T) => T)(previous) : next;
      cache.set(key, resolved);
      setValue(resolved);
    },
    [cache, key],
  );
  return [value, update, restored.current];
}
