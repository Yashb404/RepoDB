import { createHash } from 'node:crypto';
import { z } from 'zod';

const SAFE_RETURN_RE =
  /^\/(?:me|settings|new|b\/[A-Za-z0-9_-]{21}(?:\/(?:history|settings))?(?:\?rev=[1-9]\d{0,2})?)?$/;

const OAuthCookieSchema = z.strictObject({
  s: z.string().min(1),
  v: z.string().min(1),
  r: z.string().min(1),
});

export type OAuthCookiePayload = z.infer<typeof OAuthCookieSchema>;

export function challengeFor(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

export function isSafeReturnPath(path: string): boolean {
  return path.length <= 256 && SAFE_RETURN_RE.test(path);
}

export function safeReturnPath(path: unknown): string {
  return typeof path === 'string' && isSafeReturnPath(path) ? path : '/';
}

export function encodeOAuthCookie(payload: OAuthCookiePayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeOAuthCookie(raw: string | undefined): OAuthCookiePayload | null {
  if (!raw) return null;
  try {
    const json = Buffer.from(raw, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(json);
    const result = OAuthCookieSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
