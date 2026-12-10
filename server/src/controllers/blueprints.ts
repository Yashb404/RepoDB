import type { Request, Response } from 'express';
import { notFound } from '../errors.js';
import { bearerToken } from '../lib/auth.js';
import { parse } from '../lib/validate.js';
import { AddRevisionBody, CreateBlueprintBody, ForkBody, GetBlueprintQuery, isSlug } from '../schemas.js';
import { createBlueprint, deleteBlueprint, forkBlueprint, getBlueprint, listRevisions } from '../services/blueprints.js';
import { addRevision } from '../services/revisions.js';

// Controllers translate HTTP <-> service calls. No business rules here.

/** A slug that can't exist is "not found", same as one that doesn't. */
function slugParam(req: Request): string {
  const { slug } = req.params;
  if (!isSlug(slug)) throw notFound();
  return slug;
}

export async function create(req: Request, res: Response): Promise<void> {
  const input = parse(CreateBlueprintBody, req.body);
  res.status(201).json(await createBlueprint(input));
}

export async function show(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const { rev } = parse(GetBlueprintQuery, req.query);
  res.json(await getBlueprint(slug, rev));
}

export async function history(req: Request, res: Response): Promise<void> {
  res.json(await listRevisions(slugParam(req)));
}

export async function createRevision(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const token = bearerToken(req); // 401 before touching the database
  const input = parse(AddRevisionBody, req.body);
  res.status(201).json(await addRevision(slug, token, input));
}

export async function fork(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  const input = parse(ForkBody, req.body ?? {});
  res.status(201).json(await forkBlueprint(slug, input));
}

export async function remove(req: Request, res: Response): Promise<void> {
  const slug = slugParam(req);
  await deleteBlueprint(slug, bearerToken(req));
  res.status(204).end();
}
