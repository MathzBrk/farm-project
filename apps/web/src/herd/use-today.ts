import type { LocalDate } from '@family-herd/domain/herd';
import { useEffect, useState } from 'react';

import { localDateOf } from './dates';

/** The day on this phone. It is read again when the app comes back: it can stay open for days. */
export function useToday(): LocalDate {
  const [today, setToday] = useState(() => localDateOf(new Date()));
  useEffect(() => {
    const updateToday = () => {
      setToday(localDateOf(new Date()));
    };
    document.addEventListener('visibilitychange', updateToday);
    return () => {
      document.removeEventListener('visibilitychange', updateToday);
    };
  }, []);
  return today;
}
