import type { CookieOptions, Response } from 'express';
import type { AuthConfig } from '../config.js';
import { OAUTH_COOKIE_TTL_MS, SESSION_TTL_MS } from '../limits.js';

export function cookieNames(auth: AuthConfig | null) {
  const isHttps = auth?.appOrigin.startsWith('https://') ?? false;
  return {
    isHttps,
    session: isHttps ? '__Host-repodb_session' : 'repodb_session',
    oauth: isHttps ? '__Host-repodb_oauth' : 'repodb_oauth',
  };
}

export function parseCookies(header: string | undefined): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (!key) continue;
    let val = part.slice(eq + 1).trim();
    if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function baseOptions(isHttps: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttps,
  };
}

export function setOAuthCookie(res: Response, auth: AuthConfig, value: string) {
  const { isHttps, oauth } = cookieNames(auth);
  res.cookie(oauth, value, { ...baseOptions(isHttps), maxAge: OAUTH_COOKIE_TTL_MS });
}

export function clearOAuthCookie(res: Response, auth: AuthConfig) {
  const { isHttps, oauth } = cookieNames(auth);
  res.cookie(oauth, '', { ...baseOptions(isHttps), maxAge: 0 });
}

export function setSessionCookie(res: Response, auth: AuthConfig, value: string, maxAge = SESSION_TTL_MS) {
  const { isHttps, session } = cookieNames(auth);
  res.cookie(session, value, { ...baseOptions(isHttps), maxAge });
}

export function clearSessionCookie(res: Response, auth: AuthConfig) {
  const { isHttps, session } = cookieNames(auth);
  res.cookie(session, '', { ...baseOptions(isHttps), maxAge: 0 });
}
