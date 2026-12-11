import type { Request, Response } from 'express';
import type { Types } from 'mongoose';
import { AppError } from '../errors.js';
import type { SessionUser } from '../middleware/session.js';

const BEARER = /^Bearer ([A-Za-z0-9_-]{43})$/;

export interface OwnerAuth {
  token?: string;
  userId?: Types.ObjectId;
}

/** Extract the owner token from `Authorization: Bearer <token>`. Tokens never travel in URLs or bodies. */
export function bearerToken(req: Request): string {
  const match = BEARER.exec(req.get('authorization') ?? '');
  if (!match?.[1]) throw new AppError('UNAUTHORIZED', 'An owner token is required (Authorization: Bearer <token>)');
  return match[1];
}

/** Accept either a Bearer owner token or an active session. Malformed Authorization headers still fail 401. */
export function requireOwnerAuth(req: Request, res: Response): OwnerAuth {
  const rawAuth = req.get('authorization');
  let token: string | undefined;
  if (rawAuth !== undefined) {
    const match = BEARER.exec(rawAuth);
    if (!match?.[1]) throw new AppError('UNAUTHORIZED', 'An owner token is required (Authorization: Bearer <token>)');
    token = match[1];
  }

  const userId = (res.locals.user as SessionUser | undefined)?._id;
  if (!token && !userId) {
    throw new AppError('UNAUTHORIZED', 'An owner token or active session is required');
  }

  return { ...(token && { token }), ...(userId && { userId }) };
}

export function requireSessionUser(res: Response): SessionUser {
  const user = res.locals.user as SessionUser | undefined;
  if (!user) throw new AppError('UNAUTHORIZED', 'Sign-in is required');
  return user;
}
