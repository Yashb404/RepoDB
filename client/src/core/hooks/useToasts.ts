import { useSyncExternalStore } from 'react';
import { getToasts, subscribeToasts } from '../toast';

export function useToasts() {
  return useSyncExternalStore(subscribeToasts, getToasts, getToasts);
}
