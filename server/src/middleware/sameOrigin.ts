import type { RequestHandler } from 'express';
import type { AuthConfig } from '../config.js';
import { AppError } from '../errors.js';
import { cookieNames, parseCookies } from '../lib/cookies.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Second layer of CSRF defence (after SameSite=Lax): unsafe requests carrying a session cookie
// must present a matching Origin header, or Sec-Fetch-Site: same-origin when Origin is absent.
export function sameOrigin(auth: AuthConfig | null): RequestHandler {
  return (req, _res, next) => {
    if (!auth || SAFE_METHODS.has(req.method)) return next();

    const { session } = cookieNames(auth);
    const cookies = parseCookies(req.headers.cookie);
    if (!cookies[session]) return next();

    const origin = req.headers.origin;
    if (origin !== undefined) {
      if (origin === auth.appOrigin) return next();
      return next(new AppError('FORBIDDEN', 'Cross-site request refused'));
    }

    if (req.headers['sec-fetch-site'] === 'same-origin') return next();
    return next(new AppError('FORBIDDEN', 'Cross-site request refused'));
  };
}
