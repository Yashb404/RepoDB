import type { Request, Response } from 'express';
import { notFound } from '../errors.js';
import { requireOwnerAuth } from '../lib/auth.js';
import { parse } from '../lib/validate.js';
import { CreateProposalBody, isSlug, ListProposalsQuery } from '../schemas.js';
import { acceptProposal, createProposal, declineProposal, getProposal, listProposals } from '../services/proposals.js';

function slugParam(req: Request): string {
  const { slug } = req.params;
  if (!isSlug(slug)) throw notFound();
  return slug;
}

function numberParam(req: Request): number {
  const { n } = req.params;
  if (typeof n !== 'string' || !/^[1-9]\d{0,4}$/.test(n)) throw notFound();
  return Number(n);
}

export async function propose(req: Request, res: Response): Promise<void> {
  const parentSlug = slugParam(req);
  const auth = requireOwnerAuth(req, res);
  const input = parse(CreateProposalBody, req.body);
  res.status(201).json(await createProposal(parentSlug, auth, input));
}

export async function list(req: Request, res: Response): Promise<void> {
  const parentSlug = slugParam(req);
  const auth = requireOwnerAuth(req, res);
  const query = parse(ListProposalsQuery, req.query);
  res.json(await listProposals(parentSlug, auth, query));
}

export async function detail(req: Request, res: Response): Promise<void> {
  const parentSlug = slugParam(req);
  const num = numberParam(req);
  const auth = requireOwnerAuth(req, res);
  res.json(await getProposal(parentSlug, num, auth));
}

export async function accept(req: Request, res: Response): Promise<void> {
  const parentSlug = slugParam(req);
  const num = numberParam(req);
  const auth = requireOwnerAuth(req, res);
  res.json(await acceptProposal(parentSlug, num, auth));
}

export async function decline(req: Request, res: Response): Promise<void> {
  const parentSlug = slugParam(req);
  const num = numberParam(req);
  const auth = requireOwnerAuth(req, res);
  res.json(await declineProposal(parentSlug, num, auth));
}
