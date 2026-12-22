import { useEffect, useState } from 'react';
import { getLimaDateParts } from '../utils/calendarUtils';
export function useLimaToday() {
  const [today, setToday] = useState(() => getLimaDateParts());
  useEffect(() => {
    const refresh = () => {
      const next = getLimaDateParts();
      setToday((current) =>
        current.anio === next.anio && current.mes === next.mes && current.dia === next.dia
          ? current
          : next,
      );
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}
