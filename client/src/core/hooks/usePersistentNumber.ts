import { useCallback, useState } from 'react';

/** A number UI preference kept in localStorage (e.g. the results panel height), clamped to [min, max]. */
export function usePersistentNumber(key: string, initial: number, min: number, max: number): [number, (next: number) => void] {
  const clamp = useCallback((n: number) => Math.min(max, Math.max(min, Math.round(n))), [min, max]);
  const [value, setValue] = useState<number>(() => {
    try {
      const raw = Number(window.localStorage.getItem(key));
      return Number.isFinite(raw) && raw > 0 ? clamp(raw) : initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (next: number) => {
      const clamped = clamp(next);
      setValue(clamped);
      try {
        window.localStorage.setItem(key, String(clamped));
      } catch {
        // Storage disabled: keep it for this page only.
      }
    },
    [key, clamp],
  );
  return [value, set];
}
