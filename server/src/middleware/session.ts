import type { RequestHandler } from 'express';
import type { Types } from 'mongoose';
import type { AuthConfig } from '../config.js';
import { hashToken } from '../lib/capabilities.js';
import { cookieNames, parseCookies } from '../lib/cookies.js';
import { notExpired } from '../lib/mongo.js';
import { Session } from '../models/session.js';
import { User } from '../models/user.js';

export interface SessionUser {
  _id: Types.ObjectId;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

// Populates res.locals.user when a valid, unexpired session cookie is present.
// Never throws: any invalid, expired, or deleted session continues as anonymous.
export function sessionMiddleware(auth: AuthConfig | null, now: () => number = Date.now): RequestHandler {
  return async (req, res, next) => {
    if (!auth) return next();

    const { session: cookieName } = cookieNames(auth);
    const token = parseCookies(req.headers.cookie)[cookieName];
    if (!token) return next();

    try {
      const session = await Session.findOne({ tokenHash: hashToken(token), ...notExpired() })
        .select('userId expiresAt')
        .lean();
      if (!session || session.expiresAt.getTime() <= now()) return next();

      const user = await User.findById(session.userId).select('login name avatarUrl').lean();
      if (!user) return next();

      res.locals.user = {
        _id: user._id,
        login: user.login,
        name: user.name ?? null,
        avatarUrl: user.avatarUrl ?? null,
      } satisfies SessionUser;
    } catch {
      // Fall through as anonymous
    }
    return next();
  };
}
