import type { Request } from 'express';
import { AppError } from '../errors.js';

const BEARER = /^Bearer ([A-Za-z0-9_-]{43})$/;

/** Extract the owner token from `Authorization: Bearer <token>`. Tokens never travel in URLs or bodies. */
export function bearerToken(req: Request): string {
  const match = BEARER.exec(req.get('authorization') ?? '');
  if (!match?.[1]) throw new AppError('UNAUTHORIZED', 'An owner token is required (Authorization: Bearer <token>)');
  return match[1];
}
