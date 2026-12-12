import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '../src/core/ownership';
import { parseThemeChoice, readThemeChoice, resolveTheme, saveThemeChoice, THEME_KEY } from '../src/core/theme';

describe('theme', () => {
  it('parseThemeChoice accepts only the three choices', () => {
    expect(parseThemeChoice('light')).toBe('light');
    expect(parseThemeChoice('dark')).toBe('dark');
    expect(parseThemeChoice('system')).toBe('system');
    expect(parseThemeChoice(null)).toBe('system');
    expect(parseThemeChoice('purple')).toBe('system');
  });

  it('resolveTheme follows the system only when the choice is system', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
  });

  it('saves and reads back every choice', () => {
    const storage = createMemoryStorage();
    saveThemeChoice('light', storage);
    expect(storage.getItem(THEME_KEY)).toBe('light');
    expect(readThemeChoice(storage)).toBe('light');
    saveThemeChoice('system', storage);
    expect(storage.getItem(THEME_KEY)).toBe('system');
    expect(readThemeChoice(storage)).toBe('system');
  });
});
