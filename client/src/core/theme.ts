import type { StorageLike } from './ownership';

// Light/dark theme. public/theme.js applies the saved choice before first paint;
// this module owns every change after that.

export type ThemeChoice = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'repodb:theme:v1';
export const THEME_COLOR: Record<Theme, string> = { dark: '#121212', light: '#f6f6f6' };

function defaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function parseThemeChoice(raw: string | null): ThemeChoice {
  return raw === 'system' || raw === 'light' || raw === 'dark' ? raw : 'light';
}

export function resolveTheme(choice: ThemeChoice, systemPrefersLight: boolean): Theme {
  if (choice === 'system') return systemPrefersLight ? 'light' : 'dark';
  return choice;
}

export function readThemeChoice(storage: StorageLike | null = defaultStorage()): ThemeChoice {
  try {
    return parseThemeChoice(storage?.getItem(THEME_KEY) ?? null);
  } catch {
    return 'light';
  }
}

export function saveThemeChoice(choice: ThemeChoice, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(THEME_KEY, choice);
  } catch {
    // Storage disabled: the choice lasts for this page only.
  }
}

/** Writes the resolved theme onto <html> and the browser chrome colour. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}
