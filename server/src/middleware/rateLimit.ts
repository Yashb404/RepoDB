import type { RequestHandler } from 'express';
import { AppError } from '../errors.js';
import type { RateRules } from '../limits.js';
import { isDuplicateKey } from '../lib/mongo.js';
import { RateLimit } from '../models/rateLimit.js';

interface Options {
  rules: RateRules;
  now?: () => number; // injectable clock, so tests can move to the next window without waiting
}

// Counts requests per client IP in MongoDB, so every serverless instance shares one count.
// Reads (GET/HEAD) and writes (everything else) have separate budgets.
export function rateLimit({ rules, now = Date.now }: Options): RequestHandler {
  return async (req, res, next) => {
    const isLookup = req.method === 'POST' && req.baseUrl + req.path === '/api/blueprints/lookup';
    const kind = req.method === 'GET' || req.method === 'HEAD' || isLookup ? 'read' : 'write';
    const { limit, windowMs } = rules[kind];
    const t = now();
    const windowNumber = Math.floor(t / windowMs);
    const resetAtMs = (windowNumber + 1) * windowMs;
    const key = `${kind}:${req.ip ?? 'unknown'}:${windowNumber}`;

    const count = await countHit(key, new Date(resetAtMs));
    const resetSeconds = Math.max(1, Math.ceil((resetAtMs - t) / 1000));
    res.setHeader('RateLimit-Limit', limit);
    res.setHeader('RateLimit-Remaining', Math.max(0, limit - count));
    res.setHeader('RateLimit-Reset', resetSeconds);

    if (count > limit) {
      res.setHeader('Retry-After', resetSeconds);
      throw new AppError('RATE_LIMITED', 'Too many requests. Try again later.', { retryAfterSeconds: resetSeconds });
    }
    next();
  };
}

// One atomic upsert: create the counter at 1 or add 1 to it, and return the new count.
// If two first requests race, the unique index rejects one insert; it retries once as a plain increment.
async function countHit(key: string, resetAt: Date): Promise<number> {
  for (let attempt = 0; ; attempt++) {
    try {
      const doc = await RateLimit.findOneAndUpdate(
        { key },
        { $inc: { count: 1 }, $setOnInsert: { resetAt } },
        { upsert: true, returnDocument: 'after' },
      );
      if (!doc) throw new Error('rate limit upsert returned no document');
      return doc.count;
    } catch (err) {
      if (attempt === 0 && isDuplicateKey(err, 'key')) continue;
      throw err;
    }
  }
}
