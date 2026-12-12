import { MAX_CHARS, SLUG_PATTERN } from '@repodb/contract';
import { z } from 'zod';
import { HAS_RUN_KEY, ONBOARDING_DISMISSED_KEY, PINS_KEY } from './dashboard';
import { importOwnedEntries, listOwned, OWNED_KEY, OWNER_TOKEN_PATTERN, type StorageLike } from './ownership';
import { clearRecent, RECENT_KEY } from './recent';
import { applyTheme, THEME_KEY } from './theme';

// Avoid new Function() codegen in Zod v4 so strict CSP (no 'unsafe-eval') never triggers violations.
z.config({ jitless: true });

export interface KeyBackupEntry {
  slug: string;
  token: string;
  title: string;
  savedAt: string;
}

export interface KeysBackup {
  version: 1;
  exportedAt: string;
  keys: KeyBackupEntry[];
}

const KeyBackupEntrySchema = z.strictObject({
  slug: z.string().regex(SLUG_PATTERN),
  token: z.string().regex(OWNER_TOKEN_PATTERN),
  title: z.string().max(MAX_CHARS.title),
  savedAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid timestamp'),
});

const KeysBackupSchema = z.strictObject({
  version: z.literal(1),
  exportedAt: z.string(),
  keys: z.array(KeyBackupEntrySchema),
});

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function backupFilename(date = new Date()): string {
  return `repodb-keys-${date.toISOString().slice(0, 10)}.json`;
}

export function exportKeysBackup(storage?: StorageLike, now = new Date()): KeysBackup {
  return {
    version: 1,
    exportedAt: now.toISOString(),
    keys: listOwned(storage).map(({ slug, token, title, savedAt }) => ({ slug, token, title, savedAt })),
  };
}

export function downloadKeysBackup(storage?: StorageLike, now = new Date()): void {
  const json = JSON.stringify(exportKeysBackup(storage, now), null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFilename(now);
  a.click();
  URL.revokeObjectURL(url);
}

export type ParseKeysBackupResult =
  | { ok: true; data: KeysBackup }
  | { ok: false; message: string };

export function parseKeysBackup(raw: string): ParseKeysBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, message: 'The selected file is not valid JSON.' };
  }
  const result = KeysBackupSchema.safeParse(parsed);
  if (!result.success) {
    return { ok: false, message: 'Invalid backup format. Expected a RepoDB keys backup (version 1).' };
  }
  return { ok: true, data: result.data };
}

export type RestoreKeysBackupResult =
  | { ok: true; restored: number; skipped: number }
  | { ok: false; message: string };

export function restoreKeysBackup(raw: string, storage?: StorageLike): RestoreKeysBackupResult {
  const parsed = parseKeysBackup(raw);
  if (!parsed.ok) return parsed;
  const counts = importOwnedEntries(parsed.data.keys, storage);
  return { ok: true, ...counts };
}

const CLEAR_KEYS = [OWNED_KEY, PINS_KEY, RECENT_KEY, HAS_RUN_KEY, ONBOARDING_DISMISSED_KEY, THEME_KEY];

export function clearAllBrowserData(storage: StorageLike | null = defaultStorage()): void {
  if (storage) {
    for (const key of CLEAR_KEYS) {
      try {
        if (storage.removeItem) storage.removeItem(key);
        else storage.setItem(key, '');
      } catch {
        // Ignore storage errors
      }
    }
  }
  if (typeof window !== 'undefined' && storage === window.localStorage) {
    clearRecent(storage);
    // clearRecent writes [], remove RECENT_KEY right after so storage is empty.
    try {
      window.localStorage.removeItem(RECENT_KEY);
    } catch {
      // Ignore storage errors
    }
    applyTheme('light');
  }
}
