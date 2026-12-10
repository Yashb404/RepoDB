import { RULES } from '@repodb/scanner';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { disconnectDb } from '../src/db.js';

// A real mongod process, not a mock.
let mongo: MongoMemoryServer;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
});

afterAll(async () => {
  await disconnectDb();
  await mongo.stop();
});

describe('GET /api/health', () => {
  it('reports the database as up and the scanner as loaded', async () => {
    const app = createApp({ MONGODB_URI: mongo.getUri() });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up', scannerRules: RULES.length });
  });
});
