import { useCallback, useEffect, useState } from 'react';

const FLAG_EVENT = 'repodb:flag-change';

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

  useEffect(() => {
    const onFlag = (e: Event) => {
      const detail = (e as CustomEvent<{ key: string; value: boolean }>).detail;
      if (detail?.key === key) setValue(detail.value);
    };
    window.addEventListener(FLAG_EVENT, onFlag);
    return () => window.removeEventListener(FLAG_EVENT, onFlag);
  }, [key]);

  const set = useCallback(
    (next: boolean) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, next ? '1' : '0');
      } catch {
        // Storage disabled: keep it for this page only.
      }
      window.dispatchEvent(new CustomEvent(FLAG_EVENT, { detail: { key, value: next } }));
    },
    [key],
  );
  return [value, set];
}
