import type {
  AcceptProposalResult,
  CreateProposalRequest,
  CreateProposalResult,
  DeclineProposalResult,
  ProposalDetail,
  ProposalSummary,
} from '@repodb/contract';
import { ownerTokenFor } from '../ownership';
import type { ActionContext } from './blueprints';

export async function propose(
  ctx: ActionContext,
  parentSlug: string,
  input: CreateProposalRequest,
  forkOwnedByYou = false,
): Promise<CreateProposalResult> {
  const token = forkOwnedByYou ? null : ownerTokenFor(input.fromSlug, ctx.storage);
  return ctx.api.propose(parentSlug, token, input);
}

export async function listProposals(
  ctx: ActionContext,
  parentSlug: string,
  options: { status?: 'open' | 'all' | undefined } = {},
  ownedByYou = false,
): Promise<ProposalSummary[]> {
  const token = ownedByYou ? null : ownerTokenFor(parentSlug, ctx.storage);
  return ctx.api.listProposals(parentSlug, token, options);
}

export async function listMyProposals(
  ctx: ActionContext,
  parentSlug: string,
  forkSlug: string,
  forkOwnedByYou = false,
): Promise<ProposalSummary[]> {
  const token = forkOwnedByYou ? null : ownerTokenFor(forkSlug, ctx.storage);
  return ctx.api.listProposals(parentSlug, token, { from: forkSlug });
}

export async function getProposal(
  ctx: ActionContext,
  parentSlug: string,
  num: number,
  ownedByYou = false,
): Promise<ProposalDetail> {
  const token = ownedByYou ? null : ownerTokenFor(parentSlug, ctx.storage);
  return ctx.api.getProposal(parentSlug, num, token);
}

export async function acceptProposal(
  ctx: ActionContext,
  parentSlug: string,
  num: number,
  ownedByYou = false,
): Promise<AcceptProposalResult> {
  const token = ownedByYou ? null : ownerTokenFor(parentSlug, ctx.storage);
  return ctx.api.acceptProposal(parentSlug, num, token);
}

export async function declineProposal(
  ctx: ActionContext,
  parentSlug: string,
  num: number,
  ownedByYou = false,
): Promise<DeclineProposalResult> {
  const token = ownedByYou ? null : ownerTokenFor(parentSlug, ctx.storage);
  return ctx.api.declineProposal(parentSlug, num, token);
}
