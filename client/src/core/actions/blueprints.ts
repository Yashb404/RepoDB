import type { AddRevisionResult, Created, Expiry } from '@repodb/contract';
import { ApiError, type ApiClient } from '../api';
import { forgetOwner, ownerTokenFor, rememberOwner, type OwnedEntry, type StorageLike } from '../ownership';
import { removeRecent } from '../recent';
import type { RunInput } from '../runner/types';
import { scanInput } from '../secrets';

export interface ActionContext {
  api: ApiClient;
  storage?: StorageLike;
}

export function secretError(input: RunInput): ApiError | null {
  const blocking = scanInput(input).filter((f) => f.severity === 'BLOCK');
  return blocking.length
    ? new ApiError('SECRET_DETECTED', 422, 'The SQL contains what looks like a secret. Remove it and save again.', blocking)
    : null;
}

export async function saveNewBlueprint(
  ctx: ActionContext,
  input: RunInput,
  title: string,
  expiry: Expiry,
): Promise<Created> {
  const blocked = secretError(input);
  if (blocked) throw blocked;
  const created = await ctx.api.create({ ...input, title, expiry });
  rememberOwner(created.slug, created.ownerToken, title, ctx.storage);
  return created;
}

export async function saveRevision(
  ctx: ActionContext,
  slug: string,
  input: RunInput,
  message: string,
  ownedByYou: boolean,
): Promise<AddRevisionResult> {
  const blocked = secretError(input);
  if (blocked) throw blocked;
  const token = ownedByYou ? null : ownerTokenFor(slug, ctx.storage);
  return ctx.api.addRevision(slug, token, { ...input, message });
}

export async function forkBlueprint(
  ctx: ActionContext,
  slug: string,
  rev: number,
  expiry: Expiry,
  title: string,
  editedInput?: RunInput,
): Promise<Created> {
  if (editedInput) {
    const blocked = secretError(editedInput);
    if (blocked) throw blocked;
  }
  const created = await ctx.api.fork(slug, { rev, expiry });
  rememberOwner(created.slug, created.ownerToken, title, ctx.storage);
  if (editedInput) {
    await ctx.api.addRevision(created.slug, created.ownerToken, { ...editedInput, message: 'Edits made before forking' });
  }
  return created;
}

export async function deleteBlueprint(ctx: ActionContext, slug: string, ownedByYou: boolean): Promise<void> {
  const token = ownedByYou ? null : ownerTokenFor(slug, ctx.storage);
  await ctx.api.remove(slug, token);
  forgetOwner(slug, ctx.storage);
  removeRecent(slug, ctx.storage);
}

export async function linkToAccount(ctx: ActionContext, slug: string): Promise<{ slug: string }> {
  const token = ownerTokenFor(slug, ctx.storage);
  if (!token) {
    throw new ApiError('UNAUTHORIZED', 401, 'No owner key found in this browser for this blueprint.');
  }
  return ctx.api.claim(slug, token);
}

export async function linkAll(
  ctx: ActionContext,
  entries: Array<{ slug: string } & OwnedEntry>,
): Promise<{ linked: number; skipped: number }> {
  let linked = 0;
  let skipped = 0;
  for (const entry of entries) {
    try {
      await ctx.api.claim(entry.slug, entry.token);
      linked++;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        forgetOwner(entry.slug, ctx.storage);
      }
      skipped++;
    }
  }
  return { linked, skipped };
}

export async function regenerateKey(
  ctx: ActionContext,
  slug: string,
  title: string,
  ownedByYou: boolean,
): Promise<string> {
  const token = ownedByYou ? null : ownerTokenFor(slug, ctx.storage);
  const { ownerToken } = await ctx.api.regenerateKey(slug, token);
  rememberOwner(slug, ownerToken, title, ctx.storage);
  return ownerToken;
}

export async function setAttribution(
  ctx: ActionContext,
  slug: string,
  showAuthor: boolean,
): Promise<{ slug: string; showAuthor: boolean }> {
  return ctx.api.setShowAuthor(slug, showAuthor);
}
