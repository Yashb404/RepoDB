import { describe, expect, it } from 'vitest';
import {
  accountPath,
  authErrorRedirect,
  blueprintPath,
  dashboardPath,
  landingPath,
  myProposalsPath,
  playgroundPath,
  RETURN_TO_PATTERN,
} from '../src/index.js';

describe('contract routes', () => {
  const slug = 'aB12_cD34-eF56gH78iJk';

  it('every path builder output (for every blueprint tab) matches RETURN_TO_PATTERN', () => {
    const paths = [
      landingPath,
      dashboardPath,
      myProposalsPath,
      accountPath,
      playgroundPath(),
      playgroundPath('jsonb-filter'),
      blueprintPath(slug),
      blueprintPath(slug, { tab: 'sql' }),
      blueprintPath(slug, { tab: 'history' }),
      blueprintPath(slug, { tab: 'compare' }),
      blueprintPath(slug, { tab: 'compare', base: 1, head: 2 }),
      blueprintPath(slug, { tab: 'proposals' }),
      blueprintPath(slug, { tab: 'proposals', proposalNumber: 7 }),
      blueprintPath(slug, { tab: 'settings' }),
      blueprintPath(slug, { rev: 3 }),
      blueprintPath(slug, { tab: 'history', rev: 12 }),
    ];

    for (const p of paths) {
      expect(RETURN_TO_PATTERN.test(p), `Expected "${p}" to match RETURN_TO_PATTERN`).toBe(true);
    }
  });

  it('authErrorRedirect builds /?auth_error=<code>', () => {
    expect(authErrorRedirect('denied')).toBe('/?auth_error=denied');
    expect(authErrorRedirect('state')).toBe('/?auth_error=state');
    expect(authErrorRedirect('github')).toBe('/?auth_error=github');
  });
});
