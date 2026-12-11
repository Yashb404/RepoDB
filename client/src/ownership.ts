// Owner tokens are kept in this browser's localStorage, keyed by slug. There are no accounts:
// the token is the only proof of ownership, and the server never shows it again.

const STORAGE_KEY = 'repodb:owned:v1';
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url

export type OwnedEntry = { token: string; title: string; savedAt: string };
export type Owned = Record<string, OwnedEntry>;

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
    if (e && typeof e.token === 'string' && TOKEN.test(e.token) && typeof e.title === 'string' && typeof e.savedAt === 'string') {
      owned[slug] = { token: e.token, title: e.title, savedAt: e.savedAt };
    }
  }
  return owned;
}

// localStorage can throw (storage disabled, quota). Ownership then lasts only for this page view.
function read(): Owned {
  try {
    return parseOwned(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return {};
  }
}

function write(owned: Owned): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(owned));
  } catch {
    // Nothing useful to do; the share panel told the user to copy the token.
  }
}

export function ownerTokenFor(slug: string): string | null {
  return read()[slug]?.token ?? null;
}

export function rememberOwner(slug: string, token: string, title: string): void {
  write({ ...read(), [slug]: { token, title, savedAt: new Date().toISOString() } });
}

export function forgetOwner(slug: string): void {
  const owned = read();
  delete owned[slug];
  write(owned);
}

export function listOwned(): Array<{ slug: string } & OwnedEntry> {
  return Object.entries(read())
    .map(([slug, entry]) => ({ slug, ...entry }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
