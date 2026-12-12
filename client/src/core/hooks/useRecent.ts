import { useSyncExternalStore } from 'react';
import { getRecentSnapshot, subscribeRecent, type RecentEntry } from '../recent';

const SERVER_SNAPSHOT: RecentEntry[] = [];

export function useRecent(limit = 5): RecentEntry[] {
  const all = useSyncExternalStore(subscribeRecent, getRecentSnapshot, () => SERVER_SNAPSHOT);
  return all.slice(0, limit);
}
