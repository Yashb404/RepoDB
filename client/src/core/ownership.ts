// Owner keys are kept in browser storage, keyed by slug.

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'> & { removeItem?: (key: string) => void };

export const OWNED_KEY = 'repodb:owned:v1';
export const OWNER_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url

export type OwnedEntry = { token: string; title: string; savedAt: string };
export type Owned = Record<string, OwnedEntry>;

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Tolerates anything in storage: a corrupt or tampered value yields only the entries that are well formed. */
export function parseOwned(raw: string | null): Owned {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return {};
  const owned: Owned = {};
  for (const [slug, entry] of Object.entries(data)) {
    const e = entry as Partial<OwnedEntry> | null;
    if (e && typeof e.token === 'string' && OWNER_TOKEN_PATTERN.test(e.token) && typeof e.title === 'string' && typeof e.savedAt === 'string') {
      owned[slug] = { token: e.token, title: e.title, savedAt: e.savedAt };
    }
  }
  return owned;
}

function read(storage: StorageLike | null = defaultStorage()): Owned {
  if (!storage) return {};
  try {
    return parseOwned(storage.getItem(OWNED_KEY));
  } catch {
    return {};
  }
}

function write(owned: Owned, storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(OWNED_KEY, JSON.stringify(owned));
  } catch {
    // Storage disabled or quota exceeded; caller still showed the key once.
  }
}

export function importOwnedEntries(
  entries: ReadonlyArray<{ slug: string } & OwnedEntry>,
  storage: StorageLike | null = defaultStorage(),
): { restored: number; skipped: number } {
  const owned = read(storage);
  let restored = 0;
  let skipped = 0;
  for (const entry of entries) {
    if (entry.slug in owned) {
      skipped++;
    } else {
      owned[entry.slug] = { token: entry.token, title: entry.title, savedAt: entry.savedAt };
      restored++;
    }
  }
  if (restored > 0) write(owned, storage);
  return { restored, skipped };
}

export function ownerTokenFor(slug: string, storage?: StorageLike): string | null {
  return read(storage)[slug]?.token ?? null;
}

export function rememberOwner(slug: string, token: string, title: string, storage?: StorageLike): void {
  write({ ...read(storage), [slug]: { token, title, savedAt: new Date().toISOString() } }, storage);
}

export function forgetOwner(slug: string, storage?: StorageLike): void {
  const owned = read(storage);
  delete owned[slug];
  write(owned, storage);
}

export function listOwned(storage?: StorageLike): Array<{ slug: string } & OwnedEntry> {
  return Object.entries(read(storage))
    .map(([slug, entry]) => ({ slug, ...entry }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
