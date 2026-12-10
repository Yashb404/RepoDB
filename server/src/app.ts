import express, { type Express } from 'express';
import type { Config } from './config.js';
import { healthRouter } from './routes/health.js';

// Builds the app without listening or connecting, so tests and Vercel can both use it.
export function createApp(config: Pick<Config, 'MONGODB_URI'>): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // exactly one proxy (Vercel's edge) in front of us; VERIFY on deploy

  app.use('/api/health', healthRouter(config.MONGODB_URI));

  return app;
}
