import { useSyncExternalStore } from 'react';

/** Vrai tant que la requête média correspond (ex. « (min-width: 768px) »). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = matchMedia(query);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}

export const useIsDesktop = () => useMedia('(min-width: 768px)');
export const useIsWide = () => useMedia('(min-width: 1536px)');
