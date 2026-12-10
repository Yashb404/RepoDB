import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('parses a valid environment and defaults PORT', () => {
    expect(loadConfig({ MONGODB_URI: 'mongodb://x' })).toEqual({ MONGODB_URI: 'mongodb://x', PORT: 3000 });
  });

  it('throws when MONGODB_URI is missing', () => {
    expect(() => loadConfig({})).toThrow(/MONGODB_URI/);
  });
});
