import { useCallback, useState } from 'react';
import { parsePins, PINS_KEY } from '../dashboard';

export function usePins() {
  const [pinned, setPinned] = useState<Set<string>>(() => {
    try {
      return parsePins(window.localStorage.getItem(PINS_KEY));
    } catch {
      return new Set();
    }
  });

  const toggle = useCallback((slug: string) => {
    setPinned((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      try {
        window.localStorage.setItem(PINS_KEY, JSON.stringify([...next]));
      } catch {
        // Storage unavailable: keep for this session only.
      }
      return next;
    });
  }, []);

  return { pinned, toggle };
}
