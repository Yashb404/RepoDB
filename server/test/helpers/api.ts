import type { Express } from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { createApp } from '../../src/app.js';

export const SQL = {
  schemaSql: 'CREATE TABLE t (id int);',
  seedSql: 'INSERT INTO t VALUES (1);',
  querySql: 'SELECT * FROM t;',
};

export function testApp(uri: string): Express {
  return createApp({ MONGODB_URI: uri }, { logger: pino({ level: 'silent' }) });
}

/** Create a blueprint through the real API and return {slug, ownerToken}. */
export async function createViaApi(app: Express, body: object = {}): Promise<{ slug: string; ownerToken: string }> {
  const res = await request(app).post('/api/blueprints').send({ title: 'T', ...SQL, ...body });
  if (res.status !== 201) throw new Error(`create failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
