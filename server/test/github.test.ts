import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createGitHubClient, GitHubError } from '../src/lib/github.js';
import { challengeFor, decodeOAuthCookie, encodeOAuthCookie, isSafeReturnPath } from '../src/lib/oauth.js';
import { startFakeGitHub } from './helpers/fakeGitHub.js';

describe('PKCE challengeFor', () => {
  it('matches the RFC 7636 Appendix B test vector', () => {
    expect(challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });
});

describe('isSafeReturnPath', () => {
  it('accepts allow-listed paths', () => {
    const slug = 'a'.repeat(21);
    expect(isSafeReturnPath('/')).toBe(true);
    expect(isSafeReturnPath('/me')).toBe(true);
    expect(isSafeReturnPath('/settings')).toBe(true);
    expect(isSafeReturnPath('/new')).toBe(true);
    expect(isSafeReturnPath('/new?preset=jsonb-filter')).toBe(true);
    expect(isSafeReturnPath(`/b/${slug}`)).toBe(true);
    expect(isSafeReturnPath(`/b/${slug}?rev=3`)).toBe(true);
    expect(isSafeReturnPath(`/b/${slug}/history`)).toBe(true);
    expect(isSafeReturnPath(`/b/${slug}/settings`)).toBe(true);
    expect(isSafeReturnPath(`/b/${slug}/history?rev=12`)).toBe(true);
  });

  it('rejects open redirects, traversal, bad rev, and oversized strings', () => {
    const slug = 'a'.repeat(21);
    expect(isSafeReturnPath('//evil.com')).toBe(false);
    expect(isSafeReturnPath('https://evil.com')).toBe(false);
    expect(isSafeReturnPath('/\\evil.com')).toBe(false);
    expect(isSafeReturnPath('/b/../x')).toBe(false);
    expect(isSafeReturnPath('javascript:alert(1)')).toBe(false);
    expect(isSafeReturnPath('/%2F%2Fevil.com')).toBe(false);
    expect(isSafeReturnPath(`/b/${slug}?rev=0`)).toBe(false);
    expect(isSafeReturnPath(`/b/${slug}?rev=1&x=y`)).toBe(false);
    expect(isSafeReturnPath('/new?preset=../external')).toBe(false);
    expect(isSafeReturnPath('/new?preset=jsonb-filter&next=/')).toBe(false);
    expect(isSafeReturnPath('')).toBe(false);
    expect(isSafeReturnPath('/' + 'a'.repeat(2000))).toBe(false);
  });
});

describe('OAuth cookie encode/decode', () => {
  it('round-trips a valid payload', () => {
    const payload = { s: 'state-123', v: 'verifier-456', r: '/me' };
    const encoded = encodeOAuthCookie(payload);
    expect(decodeOAuthCookie(encoded)).toEqual(payload);
  });

  it('returns null for tampered, truncated, non-JSON, or wrong-shape input', () => {
    const encoded = encodeOAuthCookie({ s: 'state-123', v: 'verifier-456', r: '/me' });
    expect(decodeOAuthCookie(encoded.slice(0, -4))).toBeNull();
    expect(decodeOAuthCookie('not-base64-json!')).toBeNull();
    expect(decodeOAuthCookie(Buffer.from('{"s":123}').toString('base64url'))).toBeNull();
    expect(decodeOAuthCookie(undefined)).toBeNull();
  });
});

describe('GitHub client against fake GitHub', () => {
  let fake: Awaited<ReturnType<typeof startFakeGitHub>>;

  beforeAll(async () => {
    fake = await startFakeGitHub({ clientId: 'cid', clientSecret: 'csec' });
  });
  afterAll(async () => {
    await fake.close();
  });
  beforeEach(() => {
    fake.clearRequests();
  });

  it('exchanges code with verifier and fetches user profile, recording sent fields', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
    const redirectUri = 'http://localhost:5173/api/auth/github/callback';
    const code = fake.issueCode(
      { id: 1001, login: 'alice', name: 'Alice', avatar_url: 'https://avatars.githubusercontent.com/u/1001?v=4' },
      challengeFor(verifier),
      redirectUri,
    );

    const client = createGitHubClient({
      clientId: 'cid',
      clientSecret: 'csec',
      redirectUri,
      tokenUrl: fake.tokenUrl,
      apiUrl: fake.apiUrl,
    });

    const token = await client.exchangeCode({ code, verifier });
    const user = await client.fetchUser(token);

    expect(user).toEqual({
      id: 1001,
      login: 'alice',
      name: 'Alice',
      avatar_url: 'https://avatars.githubusercontent.com/u/1001?v=4',
    });

    const tokenReq = fake.requests.find((r) => r.path === '/login/oauth/access_token');
    expect(tokenReq?.body).toContain(`code_verifier=${verifier}`);
    expect(tokenReq?.body).toContain('client_secret=csec');
    expect(tokenReq?.body).toContain(`redirect_uri=${encodeURIComponent(redirectUri)}`);
  });

  it('throws GitHubError when token endpoint returns 200 with {error}', async () => {
    fake.failNextToken();
    const client = createGitHubClient({
      clientId: 'cid',
      clientSecret: 'csec',
      redirectUri: 'http://localhost:5173/api/auth/github/callback',
      tokenUrl: fake.tokenUrl,
      apiUrl: fake.apiUrl,
    });

    await expect(client.exchangeCode({ code: 'bad', verifier: 'v' })).rejects.toBeInstanceOf(GitHubError);
  });

  it('throws GitHubError when /user returns 500', async () => {
    fake.failNextUser(500);
    const client = createGitHubClient({
      clientId: 'cid',
      clientSecret: 'csec',
      redirectUri: 'http://localhost:5173/api/auth/github/callback',
      tokenUrl: fake.tokenUrl,
      apiUrl: fake.apiUrl,
    });

    await expect(client.fetchUser('any-token')).rejects.toBeInstanceOf(GitHubError);
  });

  it('throws GitHubError when /user returns a malformed body', async () => {
    fake.setNextUserBody({ id: 'not-an-int', login: 123 });
    const client = createGitHubClient({
      clientId: 'cid',
      clientSecret: 'csec',
      redirectUri: 'http://localhost:5173/api/auth/github/callback',
      tokenUrl: fake.tokenUrl,
      apiUrl: fake.apiUrl,
    });

    await expect(client.fetchUser('any-token')).rejects.toBeInstanceOf(GitHubError);
  });

  it('throws GitHubError on timeout', async () => {
    fake.delayNext(200);
    const client = createGitHubClient({
      clientId: 'cid',
      clientSecret: 'csec',
      redirectUri: 'http://localhost:5173/api/auth/github/callback',
      tokenUrl: fake.tokenUrl,
      apiUrl: fake.apiUrl,
      timeoutMs: 50,
    });

    await expect(client.fetchUser('any-token')).rejects.toBeInstanceOf(GitHubError);
  });
});
