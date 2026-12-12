import { useState } from 'react';
import type { StorageLike } from '../ownership';

export const WELCOME_KEY = 'repodb:welcome-seen:v1';

function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function shouldShowWelcome(storage: StorageLike | null = browserStorage()): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(WELCOME_KEY) !== '1';
  } catch {
    return true;
  }
}

export function markWelcomeSeen(storage: StorageLike | null = browserStorage()): void {
  try {
    storage?.setItem(WELCOME_KEY, '1');
  } catch {
    // Keep the prompt dismissed for this page even if browser storage is unavailable.
  }
}

export function useWelcome() {
  const [visible, setVisible] = useState(shouldShowWelcome);

  const markSeen = () => {
    setVisible(false);
    markWelcomeSeen();
  };

  return { visible, markSeen };
}
