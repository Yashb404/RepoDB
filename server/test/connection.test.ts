import request from 'supertest';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { disconnectDb } from '../src/db.js';
import { SQL, testApp } from './helpers/api.js';
import { startDb, stopDb } from './helpers/db.js';

// Regression: only /api/health used to open the connection, so on a cold serverless instance the
// first Save waited on Mongoose's command buffer and failed. Every API route must connect on its own.
let uri: string;
beforeAll(async () => {
  uri = await startDb();
  await disconnectDb(); // simulate a cold instance: a real mongod is running, nothing is connected
});
afterAll(stopDb);

it('a write as the very first request on a cold instance succeeds', async () => {
  const res = await request(testApp(uri)).post('/api/blueprints').send({ title: 'cold', ...SQL });
  expect(res.status).toBe(201);
});
