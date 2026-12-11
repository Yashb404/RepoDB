import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import stdSerializers from 'pino-std-serializers';
import type { Config } from './config.js';
import { connectDb } from './db.js';
import { notFound } from './errors.js';
import { BODY_LIMIT_BYTES, RATE_LIMITS, type RateRules } from './limits.js';
import { createLogger, REDACT_PATHS } from './logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { rateLimit } from './middleware/rateLimit.js';
import { requestId } from './middleware/requestId.js';
import { sameOrigin } from './middleware/sameOrigin.js';
import { sessionMiddleware } from './middleware/session.js';
import { authRouter, type GitHubEndpoints } from './routes/auth.js';
import { blueprintsRouter } from './routes/blueprints.js';
import { healthRouter } from './routes/health.js';
import { meRouter } from './routes/me.js';

// Routes that use the database: each opens the connection, then rate-limits, then reads the session.
const DB_ROUTES = ['/api/blueprints', '/api/auth', '/api/me'];

export interface AppOptions {
  logger?: Logger;
  rateLimits?: RateRules; // tests pass small budgets
  now?: () => number; // tests pass a controllable clock
  github?: GitHubEndpoints; // tests point this at the fake GitHub server
}

// Builds the app without listening or connecting, so tests and Vercel can both use it.
export function createApp(config: Pick<Config, 'MONGODB_URI'> & { auth?: Config['auth'] }, options: AppOptions = {}): Express {
  const logger = options.logger ?? createLogger();
  const auth = config.auth ?? null;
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
      serializers: {
        req(req) {
          const serialized = stdSerializers.req(req);
          // Drop ?code=...&state=... on the OAuth callback so secrets never reach logs; keep ?rev= elsewhere.
          if (typeof serialized.url === 'string' && serialized.url.startsWith('/api/auth/github/callback')) {
            serialized.url = '/api/auth/github/callback';
            serialized.query = {};
          }
          return serialized;
        },
      },
    }),
  );
  app.use(helmet()); // defaults include nosniff, Referrer-Policy: no-referrer, a restrictive CSP for API responses
  // Every data route opens (or reuses) the cached connection first: on a cold serverless
  // instance nothing else has connected yet. The rate limiter below needs it too.
  app.use(DB_ROUTES, async (_req, _res, next) => {
    await connectDb(config.MONGODB_URI);
    next();
  });
  // Before body parsing: a flood is turned away without reading its bodies.
  app.use(
    DB_ROUTES,
    rateLimit({ rules: options.rateLimits ?? RATE_LIMITS, ...(options.now && { now: options.now }) }),
  );
  app.use(express.json({ limit: BODY_LIMIT_BYTES })); // strict by default: only objects/arrays

  // API responses are never cached: tokens are returned once, and deletes/expiry must take effect immediately.
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', sameOrigin(auth));
  // Only on routes whose connect middleware (above) has already run: elsewhere (e.g. /api/health
  // on a cold instance) a session lookup would sit in Mongoose's buffer until it timed out.
  app.use(DB_ROUTES, sessionMiddleware(auth, options.now));

  app.use('/api/health', healthRouter(config.MONGODB_URI));
  app.use('/api/auth', authRouter(auth, options.github, options.now));
  app.use('/api/me', meRouter(auth));
  app.use('/api/blueprints', blueprintsRouter());

  // Anything not matched above. Same message for every unknown path.
  app.use((_req, _res, next) => next(notFound()));
  app.use(errorHandler(logger));

  return app;
}
