import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('parses a valid environment and defaults PORT', () => {
    expect(loadConfig({ MONGODB_URI: 'mongodb://x' })).toEqual({
      MONGODB_URI: 'mongodb://x',
      PORT: 3000,
      auth: null,
    });
  });

  it('throws when MONGODB_URI is missing', () => {
    expect(() => loadConfig({})).toThrow(/MONGODB_URI/);
  });

  it('returns auth config when GitHub vars and APP_ORIGIN are all set', () => {
    const cfg = loadConfig({
      MONGODB_URI: 'mongodb://x',
      GITHUB_CLIENT_ID: 'cid',
      GITHUB_CLIENT_SECRET: 'csec',
      APP_ORIGIN: 'https://repodb.example',
    });
    expect(cfg.auth).toEqual({
      clientId: 'cid',
      clientSecret: 'csec',
      appOrigin: 'https://repodb.example',
    });
  });

  it('strips a trailing slash from APP_ORIGIN', () => {
    const cfg = loadConfig({
      MONGODB_URI: 'mongodb://x',
      GITHUB_CLIENT_ID: 'cid',
      GITHUB_CLIENT_SECRET: 'csec',
      APP_ORIGIN: 'https://repodb.example/',
    });
    expect(cfg.auth?.appOrigin).toBe('https://repodb.example');
  });

  it('throws when only one GitHub OAuth var is set', () => {
    expect(() =>
      loadConfig({
        MONGODB_URI: 'mongodb://x',
        GITHUB_CLIENT_ID: 'cid',
        APP_ORIGIN: 'https://repodb.example',
      }),
    ).toThrow(/GITHUB_CLIENT/);

    expect(() =>
      loadConfig({
        MONGODB_URI: 'mongodb://x',
        GITHUB_CLIENT_SECRET: 'csec',
        APP_ORIGIN: 'https://repodb.example',
      }),
    ).toThrow(/GITHUB_CLIENT/);
  });

  it('throws when GitHub vars are set without APP_ORIGIN', () => {
    expect(() =>
      loadConfig({
        MONGODB_URI: 'mongodb://x',
        GITHUB_CLIENT_ID: 'cid',
        GITHUB_CLIENT_SECRET: 'csec',
      }),
    ).toThrow(/APP_ORIGIN/);
  });

  it('throws when APP_ORIGIN is not a valid URL', () => {
    expect(() =>
      loadConfig({
        MONGODB_URI: 'mongodb://x',
        GITHUB_CLIENT_ID: 'cid',
        GITHUB_CLIENT_SECRET: 'csec',
        APP_ORIGIN: 'not-a-url',
      }),
    ).toThrow(/APP_ORIGIN/);
  });
});
