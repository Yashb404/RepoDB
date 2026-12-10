import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

// Every request gets a server-generated id, echoed in the X-Request-Id header and in error bodies,
// so a user's bug report can be matched to a log line. A client-supplied id is ignored on purpose:
// it would let callers forge or collide log entries.
export const requestId: RequestHandler = (_req, res, next) => {
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
};
