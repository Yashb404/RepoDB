// The real API for Playwright: a real mongod (mongodb-memory-server), a local fake GitHub
// server on port 3200, and the same createApp as production on port 3100.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { pino } from 'pino';
import { createApp } from '../src/app.js';
import { startFakeGitHub } from './helpers/fakeGitHub.js';

const port = Number(process.env.E2E_API_PORT ?? 3100);
const mongo = await MongoMemoryServer.create();
const fake = await startFakeGitHub({ clientId: 'e2e', clientSecret: 'e2e-secret', port: 3200 });

const server = createApp(
  {
    MONGODB_URI: mongo.getUri(),
    auth: { clientId: 'e2e', clientSecret: 'e2e-secret', appOrigin: 'http://localhost:4173' },
  },
  {
    logger: pino({ level: 'warn' }),
    github: { authorizeUrl: fake.authorizeUrl, tokenUrl: fake.tokenUrl, apiUrl: fake.apiUrl },
  },
).listen(port, () => {
  console.log(`e2e API on http://localhost:${port} (fake GitHub on ${fake.baseUrl})`);
});

const stop = async () => {
  server.close();
  await fake.close();
  await mongo.stop();
  process.exit(0);
};
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
