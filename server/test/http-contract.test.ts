import { Writable } from 'node:stream';
import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { BODY_LIMIT_BYTES } from '../src/limits.js';
import { startDb, stopDb } from './helpers/db.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let uri: string;

beforeAll(async () => {
  uri = await startDb();
});
afterAll(stopDb);

function app() {
  return createApp({ MONGODB_URI: uri }, { logger: pino({ level: 'silent' }) });
}

describe('error shape', () => {
  it('unknown routes return 404 in the standard shape with the request id', async () => {
    const res = await request(app()).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found', requestId: expect.stringMatching(UUID) } });
    expect(res.headers['x-request-id']).toBe(res.body.error.requestId);
  });

  it('ignores a client-supplied request id', async () => {
    const res = await request(app()).get('/api/nope').set('X-Request-Id', 'attacker-chosen');
    expect(res.body.error.requestId).not.toBe('attacker-chosen');
    expect(res.body.error.requestId).toMatch(UUID);
  });

  it('malformed JSON returns 400 VALIDATION_ERROR', async () => {
    const res = await request(app()).post('/api/anything').set('Content-Type', 'application/json').send('{"broken": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('a body over the limit returns 413 PAYLOAD_TOO_LARGE', async () => {
    const big = JSON.stringify({ seedSql: 'x'.repeat(BODY_LIMIT_BYTES) });
    const res = await request(app()).post('/api/anything').set('Content-Type', 'application/json').send(big);
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('security headers', () => {
  it('sets helmet headers and hides the framework', async () => {
    const res = await request(app()).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['access-control-allow-origin']).toBeUndefined(); // same-origin only, no CORS
  });
});

describe('logging', () => {
  it('never writes the Authorization header to the logs', async () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _enc, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    const logged = createApp({ MONGODB_URI: uri }, { logger: pino({ level: 'info' }, sink) });
    await request(logged).get('/api/health').set('Authorization', 'Bearer super-secret-owner-token');
    const output = lines.join('');
    expect(output).toContain('/api/health'); // proves the request was logged at all
    expect(output).not.toContain('super-secret-owner-token');
  });
});
