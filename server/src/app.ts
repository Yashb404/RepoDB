import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Config } from './config.js';
import { notFound } from './errors.js';
import { BODY_LIMIT_BYTES } from './limits.js';
import { createLogger, REDACT_PATHS } from './logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import { blueprintsRouter } from './routes/blueprints.js';
import { healthRouter } from './routes/health.js';

interface AppOptions {
  logger?: Logger;
}

// Builds the app without listening or connecting, so tests and Vercel can both use it.
export function createApp(config: Pick<Config, 'MONGODB_URI'>, options: AppOptions = {}): Express {
  const logger = options.logger ?? createLogger();
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // exactly one proxy (Vercel's edge) in front of us; VERIFY on deploy

  // Order matters: id first so every later log line and error carries it.
  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => res.locals.requestId as string,
      redact: REDACT_PATHS,
    }),
  );
  app.use(helmet()); // defaults include nosniff, Referrer-Policy: no-referrer, a restrictive CSP for API responses
  app.use(express.json({ limit: BODY_LIMIT_BYTES })); // strict by default: only objects/arrays

  // API responses are never cached: tokens are returned once, and deletes/expiry must take effect immediately.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use('/api/health', healthRouter(config.MONGODB_URI));
  app.use('/api/blueprints', blueprintsRouter());

  // Anything not matched above. Same message for every unknown path.
  app.use((_req, _res, next) => next(notFound()));
  app.use(errorHandler(logger));

  return app;
}
