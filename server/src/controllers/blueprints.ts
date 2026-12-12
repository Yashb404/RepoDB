import type { LookupResponse } from '@repodb/contract';
import type { Request, Response } from 'express';
import { AppError, notFound } from '../errors.js';
import { bearerToken, requireOwnerAuth, requireSessionUser } from '../lib/auth.js';
import { parse } from '../lib/validate.js';
import type { SessionUser } from '../middleware/session.js';
import { AddRevisionBody, CreateBlueprintBody, ForkBody, GetBlueprintQuery, isSlug, LookupBody, PatchBlueprintBody } from '../schemas.js';
import {
  claimBlueprint,
  createBlueprint,
  deleteBlueprint,
  forkBlueprint,
  getBlueprint,
  listRevisions,
  regenerateOwnerKey,
  setShowAuthor,
} from '../services/blueprints.js';
import { addRevision } from '../services/revisions.js';
import { lookupBlueprints } from '../services/summaries.js';

// Controllers translate HTTP <-> service calls. No business rules here.

/** A slug that can't exist is "not found", same as one that doesn't. */
function slugParam(req: Request): string {
  const { slug } = req.params;
  if (!isSlug(slug)) throw notFound();
  return slug;
}

function assertAllowedExpiry(expiry: string, user: SessionUser | undefined) {
  if (expiry === '90d' && !user) {
    throw new AppError('VALIDATION_ERROR', '90-day expiry requires sign-in');
  }
}

export async function lookup(req: Request, res: Response): Promise<void> {
  const { slugs } = parse(LookupBody, req.body);
  const user = res.locals.user as SessionUser | undefined;
  const blueprints = await lookupBlueprints(slugs, user?._id ?? null);
  res.json({ blueprints } satisfies LookupResponse);
}

export async function create(req: Request, res: Response): Promise<void> {
  const input = parse(CreateBlueprintBody, req.body);
  const user = res.locals.user as SessionUser | undefined;
  assertAllowedExpiry(input.expiry, user);
  res.status(201).json(await createBlueprint(input, undefined, null, user?._id ?? null));
}

export async function show(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const { rev } = parse(GetBlueprintQuery, req.query);
  const user = res.locals.user as SessionUser | undefined;
  res.json(await getBlueprint(slug, rev, user?._id ?? null));
}

export async function history(req: Request, res: Response): Promise<void> {
  res.json(await listRevisions(slugParam(req)));
}

export async function createRevision(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const auth = requireOwnerAuth(req, res); // 401 before touching the database
  const input = parse(AddRevisionBody, req.body);
  res.status(201).json(await addRevision(slug, auth, input));
}

export async function fork(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const input = parse(ForkBody, req.body ?? {});
  const user = res.locals.user as SessionUser | undefined;
  assertAllowedExpiry(input.expiry, user);
  res.status(201).json(await forkBlueprint(slug, input, user?._id ?? null));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  await deleteBlueprint(slug, requireOwnerAuth(req, res));
  res.status(204).end();
}

export async function claim(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const user = requireSessionUser(res);
  const token = bearerToken(req);
  res.json(await claimBlueprint(slug, user._id, token));
}

export async function regenerateKey(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const auth = requireOwnerAuth(req, res);
  res.json(await regenerateOwnerKey(slug, auth));
}

export async function patch(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const auth = requireOwnerAuth(req, res);
  if (!auth.userId) {
    throw new AppError('FORBIDDEN', 'Link this blueprint to your account first');
  }
  const { showAuthor } = parse(PatchBlueprintBody, req.body);
  res.json(await setShowAuthor(slug, auth.userId, showAuthor));
}
