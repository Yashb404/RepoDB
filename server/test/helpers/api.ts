import type { Express } from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { createApp, type AppOptions } from '../../src/app.js';

export const SQL = {
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: 'INSERT INTO t VALUES (1);',
  querySql: 'SELECT * FROM t;',
};

// Other test files make many requests from one IP, so they get a budget they cannot exhaust.
// test/rate-limit.test.ts builds apps with real and small budgets on purpose.
const UNLIMITED = { limit: 1_000_000, windowMs: 600_000 };

export function testApp(uri: string, options: Partial<AppOptions> = {}): Express {
  return createApp(
    { MONGODB_URI: uri },
    { logger: pino({ level: 'silent' }), rateLimits: { read: UNLIMITED, write: UNLIMITED }, ...options },
  );
}

/** Create a blueprint through the real API and return {slug, ownerToken}. */
export async function createViaApi(app: Express, body: object = {}): Promise<{ slug: string; ownerToken: string }> {
  const res = await request(app).post('/api/blueprints').send({ title: 'T', ...SQL, ...body });
  if (res.status !== 201) throw new Error(`create failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
