import { describe, expect, it } from 'vitest';
import { SHORTCUTS } from '../src/core/shortcuts';

describe('shortcuts', () => {
  it('defines unique key combinations within every scope', () => {
    const seen = new Set<string>();
    for (const s of SHORTCUTS) {
      const k = `${s.scope}:${s.keys}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
    expect(SHORTCUTS.some((s) => s.description.includes('Run'))).toBe(true);
  });
});
