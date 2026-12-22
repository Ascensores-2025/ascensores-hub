import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { PageLoadingContext } from '../../hooks/usePageLoading';
import { PageLoadingSkeleton } from './pageLoadingSkeleton';

function ModulePlaceholder({
  children,
  onPending,
}: {
  children: ReactNode;
  onPending: (pending: boolean) => void;
}) {
  useEffect(() => {
    onPending(true);
    return () => onPending(false);
  }, [onPending]);
  return children;
}

// The keyed boundary restarts on navigation; data requests run immediately behind it.
export function ViewLoadingBoundary({
  children,
  pathname,
  isAdmin,
}: {
  children: ReactNode;
  pathname: string;
  isAdmin: boolean;
}) {
  const [transitionPending, setTransitionPending] = useState(true);
  const [dataPending, setDataPending] = useState(false);
  const [modulePending, setModulePending] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setTransitionPending(false), 300);
    return () => window.clearTimeout(timer);
  }, []);
  const loading = transitionPending || dataPending || modulePending;
  const placeholder = <PageLoadingSkeleton pathname={pathname} isAdmin={isAdmin} />;
  return (
    <PageLoadingContext.Provider value={setDataPending}>
      <div className="view-loading-boundary" data-loading={loading}>
        <div
          className="view-loading-content"
          aria-busy={loading}
          aria-hidden={loading || undefined}
          inert={loading || undefined}
        >
          <Suspense
            fallback={
              <ModulePlaceholder onPending={setModulePending}>{placeholder}</ModulePlaceholder>
            }
          >
            {children}
          </Suspense>
        </div>
        {loading && <div className="view-loading-layer">{placeholder}</div>}
      </div>
    </PageLoadingContext.Provider>
  );
}
