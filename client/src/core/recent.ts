import type { StorageLike } from './ownership';

export const RECENT_KEY = 'repodb:recent:v1';
export const RECENT_MAX = 20;

export interface RecentEntry {
  slug: string;
  title: string;
  rev: number;
  openedAt: string;
}

const listeners = new Set<() => void>();
const EMPTY: RecentEntry[] = [];
let cachedRaw: string | null | undefined;
let cachedParsed: RecentEntry[] = EMPTY;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function parseRecent(raw: string | null): RecentEntry[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const entries: RecentEntry[] = [];
  for (const item of data) {
    const e = item as Partial<RecentEntry> | null;
    if (e && typeof e.slug === 'string' && typeof e.title === 'string' && typeof e.openedAt === 'string') {
      entries.push({
        slug: e.slug,
        title: e.title,
        rev: typeof e.rev === 'number' && Number.isInteger(e.rev) && e.rev >= 1 ? e.rev : 1,
        openedAt: e.openedAt,
      });
    }
  }
  return entries.slice(0, RECENT_MAX);
}

export function listRecent(storage: StorageLike | null = defaultStorage()): RecentEntry[] {
  if (!storage) return [];
  try {
    return parseRecent(storage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
}

export function getRecentSnapshot(): RecentEntry[] {
  const storage = defaultStorage();
  if (!storage) return EMPTY;
  let raw: string | null;
  try {
    raw = storage.getItem(RECENT_KEY);
  } catch {
    raw = null;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedParsed = parseRecent(raw);
  }
  return cachedParsed;
}

function writeRecent(entries: RecentEntry[], storage: StorageLike | null): void {
  if (!storage) return;
  const serialized = JSON.stringify(entries);
  try {
    storage.setItem(RECENT_KEY, serialized);
  } catch {
    return;
  }
  if (typeof window !== 'undefined' && storage === window.localStorage) {
    cachedRaw = serialized;
    cachedParsed = entries;
    for (const listener of listeners) listener();
  }
}

export function recordRecent(
  entry: { slug: string; title: string; rev?: number },
  storage: StorageLike | null = defaultStorage(),
): RecentEntry[] {
  const current = listRecent(storage).filter((x) => x.slug !== entry.slug);
  const next: RecentEntry[] = [
    { slug: entry.slug, title: entry.title, rev: entry.rev ?? 1, openedAt: new Date().toISOString() },
    ...current,
  ].slice(0, RECENT_MAX);
  writeRecent(next, storage);
  return next;
}

export function removeRecent(slug: string, storage: StorageLike | null = defaultStorage()): RecentEntry[] {
  const current = listRecent(storage);
  const next = current.filter((x) => x.slug !== slug);
  if (next.length !== current.length) writeRecent(next, storage);
  return next;
}

export function clearRecent(storage: StorageLike | null = defaultStorage()): void {
  writeRecent([], storage);
}

export function subscribeRecent(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
