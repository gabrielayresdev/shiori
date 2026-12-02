'use client';

import { useSyncExternalStore } from 'react';

// Whether a media query matches. False on the server and during hydration, so
// only render with it what is not in the server HTML (e.g. expanded rows,
// which start closed).
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
