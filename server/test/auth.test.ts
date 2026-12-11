import { createHash } from 'node:crypto';
import { Writable } from 'node:stream';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { REDACT_PATHS } from '../src/logger.js';
import { Blueprint } from '../src/models/blueprint.js';
import { Revision } from '../src/models/revision.js';
import { Session } from '../src/models/session.js';
import { User } from '../src/models/user.js';
import { clearDb, startDb, stopDb } from './helpers/db.js';
import { startFakeGitHub } from './helpers/fakeGitHub.js';

let fake: Awaited<ReturnType<typeof startFakeGitHub>>;
let mongoUri: string;

beforeAll(async () => {
  mongoUri = await startDb();
  await User.syncIndexes();
  await Session.syncIndexes();
  fake = await startFakeGitHub({ clientId: 'cid', clientSecret: 'csec' });
});

afterAll(async () => {
  await fake.close();
  await stopDb();
});

beforeEach(async () => {
  await clearDb();
  fake.clearRequests();
  fake.setUsers([
    { id: 1001, login: 'alice', name: 'Alice', avatar_url: 'https://avatars.githubusercontent.com/u/1001?v=4' },
    { id: 1002, login: 'bob', name: 'Bob', avatar_url: 'https://avatars.githubusercontent.com/u/1002?v=4' },
  ]);
});

function makeApp(opts: { origin?: string; logger?: pino.Logger; rateLimits?: { read: { limit: number; windowMs: number }; write: { limit: number; windowMs: number } } } = {}) {
  return createApp(
    {
      MONGODB_URI: mongoUri,
      auth: {
        clientId: 'cid',
        clientSecret: 'csec',
        appOrigin: opts.origin ?? 'http://localhost:5173',
      },
    },
    {
      github: {
        authorizeUrl: fake.authorizeUrl,
        tokenUrl: fake.tokenUrl,
        apiUrl: fake.apiUrl,
      },
      ...(opts.logger && { logger: opts.logger }),
      ...(opts.rateLimits && { rateLimits: opts.rateLimits }),
    },
  );
}

function getSetCookies(res: request.Response): string[] {
  const raw: unknown = res.headers['set-cookie'];
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  return typeof raw === 'string' ? [raw] : [];
}

function extractCookieValue(setCookie: string[] | undefined, name: string): string | undefined {
  if (!setCookie) return undefined;
  for (const header of setCookie) {
    const [pair] = header.split(';');
    if (!pair) continue;
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    if (pair.slice(0, eq).trim() === name) return decodeURIComponent(pair.slice(eq + 1).trim());
  }
  return undefined;
}

async function signInAgent(app: ReturnType<typeof makeApp>, login = 'alice', returnTo = '/me') {
  const agent = request.agent(app);
  const startRes = await agent.get(`/api/auth/github/start?returnTo=${encodeURIComponent(returnTo)}`);
  expect(startRes.status).toBe(302);
  const authUrl = startRes.headers.location as string;

  // Hit fake GitHub authorize page and click "Continue as <login>"
  const ghPage = await fetch(authUrl);
  const html = await ghPage.text();
  const match = html.match(new RegExp(`href="([^"]+)">Continue as ${login}<`));
  expect(match).not.toBeNull();
  const approveRes = await fetch(`${fake.baseUrl}${match![1]}`, { redirect: 'manual' });
  expect(approveRes.status).toBe(302);

  const callbackUrl = new URL(approveRes.headers.get('location')!);
  const cbRes = await agent.get(callbackUrl.pathname + callbackUrl.search);
  return { agent, startRes, cbRes, callbackUrl };
}

describe('GET /api/auth/github/start', () => {
  it('redirects to GitHub with PKCE S256 and sets httpOnly oauth cookie', async () => {
    const app = makeApp({ origin: 'http://localhost:5173' });
    const res = await request(app).get('/api/auth/github/start?returnTo=/me');
    expect(res.status).toBe(302);
    const location = new URL(res.headers.location as string);
    expect(location.origin + location.pathname).toBe(fake.authorizeUrl);
    expect(location.searchParams.get('client_id')).toBe('cid');
    expect(location.searchParams.get('redirect_uri')).toBe('http://localhost:5173/api/auth/github/callback');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('code_challenge')).toBeTruthy();
    expect(location.searchParams.get('state')).toBeTruthy();
    expect(location.searchParams.get('scope')).toBeNull();

    const setCookie = getSetCookies(res);
    expect(setCookie.some((c) => c.startsWith('repodb_oauth='))).toBe(true);
    expect(setCookie[0]).toContain('HttpOnly');
    expect(setCookie[0]).toContain('SameSite=Lax');
    expect(setCookie[0]).toContain('Path=/');
    expect(setCookie[0]).toContain('Max-Age=600');
    expect(setCookie[0]).not.toContain('Secure');
  });

  it('uses __Host- prefix and Secure flag when APP_ORIGIN is https', async () => {
    const app = makeApp({ origin: 'https://repodb.example' });
    const res = await request(app).get('/api/auth/github/start?returnTo=/me');
    const setCookie = getSetCookies(res);
    expect(setCookie.some((c) => c.startsWith('__Host-repodb_oauth='))).toBe(true);
    expect(setCookie[0]).toContain('Secure');
  });

  it('sanitizes unsafe returnTo to /', async () => {
    const app = makeApp();
    const { cbRes } = await signInAgent(app, 'alice', '//evil.com');
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe('/');
  });
});

describe('GET /api/auth/github/callback', () => {
  it('creates user, stores only hashed session token, sets cookie, clears oauth cookie, redirects', async () => {
    const app = makeApp();
    const { cbRes } = await signInAgent(app, 'alice', '/me');
    expect(cbRes.status).toBe(302);
    expect(cbRes.headers.location).toBe('/me');

    const setCookie = getSetCookies(cbRes);
    const sessionToken = extractCookieValue(setCookie, 'repodb_session');
    expect(sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(setCookie.some((c) => c.startsWith('repodb_oauth=;') && c.includes('Max-Age=0'))).toBe(true);

    const user = await User.findOne({ githubId: 1001 }).lean();
    expect(user).toMatchObject({ githubId: 1001, login: 'alice', name: 'Alice' });

    const expectedHash = createHash('sha256').update(sessionToken!).digest('hex');
    const session = await Session.findOne({ tokenHash: expectedHash }).lean();
    expect(session).not.toBeNull();
    expect(session?.userId.toString()).toBe(user?._id.toString());

    // Neither raw session cookie nor GitHub access token appears in any collection
    const allDocs = JSON.stringify([
      await User.find().lean(),
      await Session.find().lean(),
      await Blueprint.find().lean(),
      await Revision.find().lean(),
    ]);
    expect(allDocs).not.toContain(sessionToken!);
    expect(allDocs).not.toContain('gho_');
  });

  it('updates login on second sign-in with the same numeric githubId', async () => {
    const app = makeApp();
    await signInAgent(app, 'alice', '/me');
    const first = await User.findOne({ githubId: 1001 }).lean();

    fake.setUsers([
      { id: 1001, login: 'alice-renamed', name: 'Alice New', avatar_url: 'https://avatars.githubusercontent.com/u/1001?v=4' },
    ]);
    await signInAgent(app, 'alice-renamed', '/me');
    const second = await User.findOne({ githubId: 1001 }).lean();

    expect(second?._id.toString()).toBe(first?._id.toString());
    expect(second?.login).toBe('alice-renamed');
    expect(await User.countDocuments()).toBe(1);
    expect(await Session.countDocuments()).toBe(2);
  });

  it('handles failure cases cleanly: redirects to /?auth_error=..., creates nothing, clears oauth cookie', async () => {
    const app = makeApp();

    // 1. State mismatch
    const agent1 = request.agent(app);
    await agent1.get('/api/auth/github/start?returnTo=/me');
    const r1 = await agent1.get('/api/auth/github/callback?code=abc&state=wrong');
    expect(r1.status).toBe(302);
    expect(r1.headers.location).toBe('/?auth_error=state');
    expect(getSetCookies(r1).some((c) => c.startsWith('repodb_oauth=;') && c.includes('Max-Age=0'))).toBe(true);

    // 2. No oauth cookie
    const r2 = await request(app).get('/api/auth/github/callback?code=abc&state=xyz');
    expect(r2.status).toBe(302);
    expect(r2.headers.location).toBe('/?auth_error=state');

    // 3. Malformed oauth cookie
    const r3 = await request(app).get('/api/auth/github/callback?code=abc&state=xyz').set('Cookie', 'repodb_oauth=not-valid');
    expect(r3.status).toBe(302);
    expect(r3.headers.location).toBe('/?auth_error=state');

    // 4. No code
    const agent4 = request.agent(app);
    const s4 = await agent4.get('/api/auth/github/start?returnTo=/me');
    const st4 = new URL(s4.headers.location as string).searchParams.get('state')!;
    const r4 = await agent4.get(`/api/auth/github/callback?state=${st4}`);
    expect(r4.status).toBe(302);
    expect(r4.headers.location).toBe('/?auth_error=github');

    // 5. access_denied
    const agent5 = request.agent(app);
    const s5 = await agent5.get('/api/auth/github/start?returnTo=/me');
    const st5 = new URL(s5.headers.location as string).searchParams.get('state')!;
    const r5 = await agent5.get(`/api/auth/github/callback?error=access_denied&state=${st5}`);
    expect(r5.status).toBe(302);
    expect(r5.headers.location).toBe('/?auth_error=denied');

    // 6. Token endpoint returns bad_verification_code
    fake.failNextToken();
    const { cbRes: r6 } = await signInAgent(app, 'alice', '/me');
    expect(r6.status).toBe(302);
    expect(r6.headers.location).toBe('/?auth_error=github');

    // 7. /user returns 500
    fake.failNextUser(500);
    const { cbRes: r7 } = await signInAgent(app, 'alice', '/me');
    expect(r7.status).toBe(302);
    expect(r7.headers.location).toBe('/?auth_error=github');

    expect(await User.countDocuments()).toBe(0);
    expect(await Session.countDocuments()).toBe(0);
  });

  it('rejects a replayed callback code', async () => {
    const app = makeApp();
    const { callbackUrl } = await signInAgent(app, 'alice', '/me');
    // Start a fresh flow to get a valid state cookie, then replay the old code
    const agent2 = request.agent(app);
    const s2 = await agent2.get('/api/auth/github/start?returnTo=/me');
    const st2 = new URL(s2.headers.location as string).searchParams.get('state')!;
    const replay = await agent2.get(`/api/auth/github/callback?code=${callbackUrl.searchParams.get('code')}&state=${st2}`);
    expect(replay.status).toBe(302);
    expect(replay.headers.location).toBe('/?auth_error=github');
  });
});

describe('GET /api/auth/me and POST /api/auth/logout', () => {
  it('returns the signed-in user and clears it on logout', async () => {
    const app = makeApp();
    const { agent } = await signInAgent(app, 'alice', '/me');

    const me1 = await agent.get('/api/auth/me');
    expect(me1.status).toBe(200);
    expect(me1.body).toEqual({
      enabled: true,
      user: { login: 'alice', name: 'Alice', avatarUrl: 'https://avatars.githubusercontent.com/u/1001?v=4' },
    });

    const out = await agent.post('/api/auth/logout').set('Origin', 'http://localhost:5173');
    expect(out.status).toBe(204);
    expect(getSetCookies(out).some((c) => c.startsWith('repodb_session=;') && c.includes('Max-Age=0'))).toBe(true);
    expect(await Session.countDocuments()).toBe(0);

    const me2 = await agent.get('/api/auth/me');
    expect(me2.body).toEqual({ enabled: true, user: null });
  });

  it('returns user: null for expired session, garbage cookie, deleted session, or deleted user', async () => {
    const app = makeApp();
    const { agent } = await signInAgent(app, 'alice', '/me');

    // Expired session (without waiting for TTL monitor; use native collection to bypass immutable: true)
    await Session.collection.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();

    // Garbage cookie
    expect((await request(app).get('/api/auth/me').set('Cookie', 'repodb_session=garbage')).body.user).toBeNull();

    // Deleted user
    const { agent: agent2 } = await signInAgent(app, 'bob', '/me');
    await User.deleteMany({ githubId: 1002 });
    expect((await agent2.get('/api/auth/me')).body.user).toBeNull();

    // Logout with no session returns 204
    expect((await request(app).post('/api/auth/logout')).status).toBe(204);
  });

  it('returns enabled: false and 404 on start/callback when sign-in is off', async () => {
    const app = createApp({ MONGODB_URI: mongoUri, auth: null });
    expect((await request(app).get('/api/auth/me')).body).toEqual({ enabled: false, user: null });
    expect((await request(app).get('/api/auth/github/start')).status).toBe(404);
    expect((await request(app).get('/api/auth/github/callback')).status).toBe(404);
  });
});

describe('CSRF sameOrigin middleware', () => {
  const validBp = { title: 't', schemaSql: 'create table t(id int);', seedSql: '', querySql: 'select 1;', expiry: '1h' };

  it('blocks cross-site session writes and allows matching Origin or Bearer-only requests', async () => {
    const app = makeApp({ origin: 'http://localhost:5173' });
    const { agent } = await signInAgent(app, 'alice', '/me');

    const evilOrigin = await agent.post('/api/blueprints').set('Origin', 'https://evil.example').send(validBp);
    expect(evilOrigin.status).toBe(403);

    const crossSite = await agent.post('/api/blueprints').set('Sec-Fetch-Site', 'cross-site').send(validBp);
    expect(crossSite.status).toBe(403);

    const sameOriginHeader = await agent.post('/api/blueprints').set('Origin', 'http://localhost:5173').send(validBp);
    expect(sameOriginHeader.status).toBe(201);

    const secFetchSameOrigin = await agent.post('/api/blueprints').set('Sec-Fetch-Site', 'same-origin').send(validBp);
    expect(secFetchSameOrigin.status).toBe(201);

    // Bearer-only request without cookie or Origin is unaffected
    const anon = await request(app).post('/api/blueprints').send(validBp);
    expect(anon.status).toBe(201);
  });
});

describe('Log redaction and rate limit on /api/auth', () => {
  it('never logs session cookies, OAuth codes, states, verifiers, client secrets, or access tokens', async () => {
    let logs = '';
    const stream = new Writable({
      write(chunk, _enc, cb) {
        logs += chunk.toString();
        cb();
      },
    });
    const logger = pino({ level: 'info', redact: REDACT_PATHS }, stream);
    const app = makeApp({ logger });

    const { cbRes, callbackUrl } = await signInAgent(app, 'alice', '/me');
    const sessionToken = extractCookieValue(getSetCookies(cbRes), 'repodb_session')!;
    const code = callbackUrl.searchParams.get('code')!;
    const state = callbackUrl.searchParams.get('state')!;

    expect(logs).not.toContain(sessionToken);
    expect(logs).not.toContain(code);
    expect(logs).not.toContain(state);
    expect(logs).not.toContain('csec');
    expect(logs).not.toContain('gho_');
  });

  it('counts /api/auth/* against the rate limit', async () => {
    const app = makeApp({
      rateLimits: {
        read: { limit: 2, windowMs: 60_000 },
        write: { limit: 2, windowMs: 60_000 },
      },
    });
    expect((await request(app).get('/api/auth/me')).status).toBe(200);
    expect((await request(app).get('/api/auth/me')).status).toBe(200);
    expect((await request(app).get('/api/auth/me')).status).toBe(429);
  });
});
