import { describe, expect, it } from 'vitest';
import { shouldShowWelcome, markWelcomeSeen, WELCOME_KEY } from '../src/core/hooks/useWelcome';
import { createMemoryStorage } from '../src/core/ownership';

describe('welcome prompt', () => {
  it('shows when the flag is absent and hides when it is present', () => {
    const storage = createMemoryStorage();
    expect(shouldShowWelcome(storage)).toBe(true);

    markWelcomeSeen(storage);
    expect(storage.getItem(WELCOME_KEY)).toBe('1');
    expect(shouldShowWelcome(storage)).toBe(false);
  });

  it('shows for the current page when storage is unavailable', () => {
    const storage = {
      getItem: () => {
        throw new Error('storage unavailable');
      },
      setItem: () => {
        throw new Error('storage unavailable');
      },
      removeItem: () => undefined,
      clear: () => undefined,
      key: () => null,
      get length() {
        return 0;
      },
    };

    expect(shouldShowWelcome(storage)).toBe(true);
    expect(() => markWelcomeSeen(storage)).not.toThrow();
  });
});
