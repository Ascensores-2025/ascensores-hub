import { createContext, useContext, useEffect, type Dispatch, type SetStateAction } from 'react';

export const PageLoadingContext = createContext<Dispatch<SetStateAction<boolean>> | null>(null);

export function usePageLoading(loading: boolean) {
  const reportLoading = useContext(PageLoadingContext);
  useEffect(() => {
    reportLoading?.(loading);
  }, [loading, reportLoading]);
}
