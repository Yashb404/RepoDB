import type { ActionContext } from './blueprints';

export async function signOut(ctx: Pick<ActionContext, 'api'>): Promise<void> {
  await ctx.api.logout();
}

export async function deleteAccount(ctx: Pick<ActionContext, 'api'>): Promise<void> {
  await ctx.api.deleteAccount();
}
