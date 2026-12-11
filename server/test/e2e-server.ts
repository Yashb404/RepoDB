// The real API for Playwright: a real mongod (mongodb-memory-server) and the same createApp as
// production, on port 3100. Started by client/playwright.config.ts; fresh database every run.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { pino } from 'pino';
import { createApp } from '../src/app.js';

const port = Number(process.env.E2E_API_PORT ?? 3100);
const mongo = await MongoMemoryServer.create();
const server = createApp({ MONGODB_URI: mongo.getUri() }, { logger: pino({ level: 'warn' }) }).listen(port, () => {
  console.log(`e2e API on http://localhost:${port}`);
});

const stop = async () => {
  server.close();
  await mongo.stop();
  process.exit(0);
};
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
