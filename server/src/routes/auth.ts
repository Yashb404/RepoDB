import { randomBytes, timingSafeEqual } from 'node:crypto';
import { authErrorRedirect, type AuthMe } from '@repodb/contract';
import { Router } from 'express';
import type { AuthConfig } from '../config.js';
import { notFound } from '../errors.js';
import { SESSION_TTL_MS } from '../limits.js';
import { hashToken } from '../lib/capabilities.js';
import {
  clearOAuthCookie,
  clearSessionCookie,
  cookieNames,
  parseCookies,
  setOAuthCookie,
  setSessionCookie,
} from '../lib/cookies.js';
import { createGitHubClient, DEFAULT_GITHUB_URLS, GitHubError } from '../lib/github.js';
import { challengeFor, decodeOAuthCookie, encodeOAuthCookie, safeReturnPath } from '../lib/oauth.js';
import type { SessionUser } from '../middleware/session.js';
import { Session } from '../models/session.js';
import { User } from '../models/user.js';

export interface GitHubEndpoints {
  authorizeUrl?: string;
  tokenUrl?: string;
  apiUrl?: string;
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

function sanitizeAvatarUrl(url: string): string | null {
  return url.startsWith('https://avatars.githubusercontent.com/') ? url : null;
}

export function authRouter(auth: AuthConfig | null, githubUrls: GitHubEndpoints = {}, now: () => number = Date.now): Router {
  const router = Router();
  const authorizeUrl = githubUrls.authorizeUrl ?? DEFAULT_GITHUB_URLS.authorizeUrl;

  router.get('/me', (_req, res) => {
    const user = res.locals.user as SessionUser | undefined;
    const payload: AuthMe = {
      enabled: auth !== null,
      user: user ? { login: user.login, name: user.name, avatarUrl: user.avatarUrl } : null,
    };
    res.json(payload);
  });

  router.get('/github/start', (req, res, next) => {
    if (!auth) return next(notFound());

    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const returnTo = safeReturnPath(req.query.returnTo);
    const redirectUri = `${auth.appOrigin}/api/auth/github/callback`;

    setOAuthCookie(res, auth, encodeOAuthCookie({ s: state, v: verifier, r: returnTo }));

    const url = new URL(authorizeUrl);
    url.searchParams.set('client_id', auth.clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', challengeFor(verifier));
    url.searchParams.set('code_challenge_method', 'S256');
    res.redirect(302, url.toString());
  });

  router.get('/github/callback', async (req, res, next) => {
    if (!auth) return next(notFound());

    const { oauth: oauthCookieName } = cookieNames(auth);
    const rawCookie = parseCookies(req.headers.cookie)[oauthCookieName];
    clearOAuthCookie(res, auth);

    if (req.query.error === 'access_denied') {
      return res.redirect(302, authErrorRedirect('denied'));
    }

    const cookie = decodeOAuthCookie(rawCookie);
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    if (!cookie || !state || !safeEqualString(state, cookie.s)) {
      return res.redirect(302, authErrorRedirect('state'));
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    if (!code) {
      return res.redirect(302, authErrorRedirect('github'));
    }

    try {
      const gh = createGitHubClient({
        clientId: auth.clientId,
        clientSecret: auth.clientSecret,
        redirectUri: `${auth.appOrigin}/api/auth/github/callback`,
        ...(githubUrls.tokenUrl && { tokenUrl: githubUrls.tokenUrl }),
        ...(githubUrls.apiUrl && { apiUrl: githubUrls.apiUrl }),
      });
      const accessToken = await gh.exchangeCode({ code, verifier: cookie.v });
      const ghUser = await gh.fetchUser(accessToken);

      const user = await User.findOneAndUpdate(
        { githubId: ghUser.id },
        {
          $set: {
            login: ghUser.login,
            name: ghUser.name,
            avatarUrl: sanitizeAvatarUrl(ghUser.avatar_url),
            lastLoginAt: new Date(now()),
          },
        },
        { upsert: true, returnDocument: 'after' },
      );

      const sessionToken = randomBytes(32).toString('base64url');
      await Session.create({
        tokenHash: hashToken(sessionToken),
        userId: user._id,
        expiresAt: new Date(now() + SESSION_TTL_MS),
      });

      setSessionCookie(res, auth, sessionToken);
      return res.redirect(302, safeReturnPath(cookie.r));
    } catch (err) {
      if (err instanceof GitHubError) {
        return res.redirect(302, authErrorRedirect('github'));
      }
      return next(err);
    }
  });

  router.post('/logout', async (req, res) => {
    if (auth) {
      const { session: sessionCookieName } = cookieNames(auth);
      const token = parseCookies(req.headers.cookie)[sessionCookieName];
      if (token) {
        await Session.deleteOne({ tokenHash: hashToken(token) });
      }
      clearSessionCookie(res, auth);
    }
    res.status(204).end();
  });

  return router;
}
