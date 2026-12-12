import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RATE_LIMITS } from '../src/limits.js';
import { RateLimit } from '../src/models/rateLimit.js';
import { Blueprint } from '../src/models/blueprint.js';
import { createApp } from '../src/app.js';
import { pino } from 'pino';
import { clearDb, startDb, stopDb } from './helpers/db.js';
import { SQL, testApp } from './helpers/api.js';

let uri: string;
beforeAll(async () => {
  uri = await startDb();
  await RateLimit.init(); // build the unique index before any test relies on it
});
afterAll(stopDb);
beforeEach(clearDb);

const WINDOW = 60_000;
const small = { read: { limit: 5, windowMs: WINDOW }, write: { limit: 3, windowMs: WINDOW } };
const create = (app: ReturnType<typeof testApp>, ip = '1.2.3.4') =>
  request(app).post('/api/blueprints').set('X-Forwarded-For', ip).send({ title: 'T', ...SQL });

describe('limits', () => {
  it('allows exactly the limit, then answers 429 in the standard error shape', async () => {
    const fixed = Date.now();
    const app = testApp(uri, { rateLimits: small, now: () => fixed });
    for (let i = 0; i < 3; i++) expect((await create(app)).status).toBe(201);

    const res = await create(app);
    expect(res.status).toBe(429);
    expect(res.body.error).toMatchObject({ code: 'RATE_LIMITED', message: expect.any(String) });
    expect(res.body.error.requestId).toEqual(expect.any(String));
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(res.headers['ratelimit-remaining']).toBe('0');
    expect(res.headers['ratelimit-limit']).toBe('3');
  });

  it('counts down RateLimit-Remaining', async () => {
    const fixed = Date.now();
    const app = testApp(uri, { rateLimits: small, now: () => fixed });
    const first = await create(app);
    const second = await create(app);
    expect(first.headers['ratelimit-remaining']).toBe('2');
    expect(second.headers['ratelimit-remaining']).toBe('1');
  });

  it('turns a refused write away before it creates anything', async () => {
    const app = testApp(uri, { rateLimits: small });
    for (let i = 0; i < 3; i++) await create(app);
    await create(app);
    expect(await Blueprint.countDocuments()).toBe(3);
  });

  it('counts requests that fail validation, so junk cannot be sent for free', async () => {
    const app = testApp(uri, { rateLimits: small });
    for (let i = 0; i < 3; i++) expect((await request(app).post('/api/blueprints').set('X-Forwarded-For', '1.2.3.4').send({ title: 5 })).status).toBe(400);
    expect((await create(app)).status).toBe(429);
  });

  it('keeps separate budgets for reads and writes', async () => {
    const app = testApp(uri, { rateLimits: small });
    for (let i = 0; i < 4; i++) await create(app); // writes exhausted
    const read = await request(app).get('/api/blueprints/aaaaaaaaaaaaaaaaaaaaa').set('X-Forwarded-For', '1.2.3.4');
    expect(read.status).toBe(404); // a normal answer, not 429
  });

  it('limits reads too', async () => {
    const app = testApp(uri, { rateLimits: small });
    const get = () => request(app).get('/api/blueprints/aaaaaaaaaaaaaaaaaaaaa').set('X-Forwarded-For', '1.2.3.4');
    for (let i = 0; i < 5; i++) expect((await get()).status).toBe(404);
    expect((await get()).status).toBe(429);
  });

  it('does not limit /api/health', async () => {
    const app = testApp(uri, { rateLimits: { read: { limit: 1, windowMs: WINDOW }, write: { limit: 1, windowMs: WINDOW } } });
    for (let i = 0; i < 5; i++) expect((await request(app).get('/api/health')).status).not.toBe(429);
  });

  it('ships with the documented budgets: 30 writes and 300 reads per 10 minutes', async () => {
    expect(RATE_LIMITS).toEqual({
      read: { limit: 300, windowMs: 600_000 },
      write: { limit: 30, windowMs: 600_000 },
    });
    // The production default, not a test override: the 31st write from one IP is refused.
    const app = createApp({ MONGODB_URI: uri }, { logger: pino({ level: 'silent' }) });
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await request(app).post('/api/blueprints').set('X-Forwarded-For', '8.8.8.8').send({ title: 5 })).status);
    expect(statuses.slice(0, 30).every((s) => s === 400)).toBe(true);
    expect(statuses[30]).toBe(429);
  });
});

describe('who is counted', () => {
  it('gives every client IP its own budget', async () => {
    const fixed = Date.now();
    const app = testApp(uri, { rateLimits: small, now: () => fixed });
    for (let i = 0; i < 3; i++) await create(app, '1.2.3.4');
    expect((await create(app, '1.2.3.4')).status).toBe(429);
    expect((await create(app, '5.6.7.8')).status).toBe(201);
  });

  it('ignores addresses a client prepends to X-Forwarded-For (only the proxy-added one counts)', async () => {
    const fixed = Date.now();
    const app = testApp(uri, { rateLimits: small, now: () => fixed });
    // Same real IP (rightmost), different spoofed prefixes: still one budget.
    for (let i = 0; i < 3; i++) await create(app, `9.9.9.${i}, 1.2.3.4`);
    expect((await create(app, '7.7.7.7, 1.2.3.4')).status).toBe(429);
  });
});

describe('windows', () => {
  it('stores one counter per IP and window, ending when the window ends', async () => {
    const t = 10 * WINDOW + 12_345;
    const app = testApp(uri, { rateLimits: small, now: () => t });
    await create(app);
    const doc = await RateLimit.findOne().lean();
    expect(doc?.key).toBe('write:1.2.3.4:10');
    expect(doc?.count).toBe(1);
    expect(doc?.resetAt.getTime()).toBe(11 * WINDOW);
  });

  it('starts a fresh budget in the next window', async () => {
    let t = 10 * WINDOW;
    const app = testApp(uri, { rateLimits: small, now: () => t });
    for (let i = 0; i < 3; i++) await create(app);
    expect((await create(app)).status).toBe(429);
    t += WINDOW; // the next window, no waiting
    expect((await create(app)).status).toBe(201);
  });

  it('reports seconds until the window ends in RateLimit-Reset and Retry-After', async () => {
    const t = 10 * WINDOW + 15_000; // 45 s left
    const app = testApp(uri, { rateLimits: small, now: () => t });
    for (let i = 0; i < 3; i++) await create(app);
    const res = await create(app);
    expect(res.headers['retry-after']).toBe('45');
    expect(res.headers['ratelimit-reset']).toBe('45');
  });
});

describe('under concurrency', () => {
  it('lets exactly `limit` of 60 simultaneous requests through, with no errors', async () => {
    const app = testApp(uri, { rateLimits: { read: { limit: 20, windowMs: WINDOW }, write: small.write } });
    const results = await Promise.all(
      Array.from({ length: 60 }, () => request(app).get('/api/blueprints/aaaaaaaaaaaaaaaaaaaaa').set('X-Forwarded-For', '1.2.3.4')),
    );
    const count = (status: number) => results.filter((r) => r.status === status).length;
    expect(count(404)).toBe(20);
    expect(count(429)).toBe(40);
    expect(results.filter((r) => r.status >= 500)).toHaveLength(0);
    expect((await RateLimit.findOne().lean())?.count).toBe(60); // every hit was counted, none lost
  });
});

describe('storage', () => {
  it('has a unique index on key and a cleanup TTL on resetAt', async () => {
    const indexes = await RateLimit.collection.indexes();
    const byKey = indexes.find((i) => i.key.key === 1);
    const byReset = indexes.find((i) => i.key.resetAt === 1);
    expect(byKey?.unique).toBe(true);
    expect(byReset?.expireAfterSeconds).toBe(0);
  });

  it('rejects a second counter for the same key', async () => {
    await RateLimit.create({ key: 'write:x:1', count: 1, resetAt: new Date() });
    await expect(RateLimit.create({ key: 'write:x:1', count: 1, resetAt: new Date() })).rejects.toMatchObject({ code: 11000 });
  });
});
