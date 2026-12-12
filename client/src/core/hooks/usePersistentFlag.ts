import { useCallback, useState } from 'react';

/** A boolean UI preference kept in localStorage (e.g. a collapsed sidebar). */
export function usePersistentFlag(key: string, initial: boolean): [boolean, (next: boolean) => void] {
  const [value, setValue] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? initial : raw === '1';
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (next: boolean) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, next ? '1' : '0');
      } catch {
        // Storage disabled: keep it for this page only.
      }
    },
    [key],
  );
  return [value, set];
}
