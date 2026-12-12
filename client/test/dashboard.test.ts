import type { MyBlueprint } from '@repodb/contract';
import { describe, expect, it } from 'vitest';
import { computeOnboardingSteps, parsePins, sortBlueprints } from '../src/core/dashboard';

function bp(overrides: Partial<MyBlueprint> & { slug: string }): MyBlueprint {
  return {
    title: overrides.slug,
    latestRev: 1,
    forkCount: 0,
    forkedFrom: null,
    showAuthor: false,
    openProposals: 0,
    expiresAt: '2026-12-20T00:00:00.000Z',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    ...overrides,
  };
}

describe('dashboard sorting', () => {
  it('orders by updatedAt descending for updated sort', () => {
    const a = bp({ slug: 'a', createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z' });
    const b = bp({ slug: 'b', createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z' });
    const c = bp({ slug: 'c', createdAt: '2026-12-09T00:00:00.000Z', updatedAt: '2026-12-13T00:00:00.000Z' });

    expect(sortBlueprints([a, b, c], 'updated').map((x) => x.slug)).toEqual(['c', 'a', 'b']);
    expect(sortBlueprints([a, b, c], 'newest').map((x) => x.slug)).toEqual(['b', 'a', 'c']);
  });

  it('sorts pinned slugs first while preserving chosen sort within each group', () => {
    const a = bp({ slug: 'a', updatedAt: '2026-12-12T00:00:00.000Z' });
    const b = bp({ slug: 'b', updatedAt: '2026-12-11T00:00:00.000Z' });
    const c = bp({ slug: 'c', updatedAt: '2026-12-13T00:00:00.000Z' });

    expect(sortBlueprints([a, b, c], 'updated', new Set(['b', 'a'])).map((x) => x.slug)).toEqual(['a', 'b', 'c']);
  });

  it('returns an empty set when pins JSON is corrupt or non-string', () => {
    expect(parsePins(null)).toEqual(new Set());
    expect(parsePins('{broken')).toEqual(new Set());
    expect(parsePins('123')).toEqual(new Set());
    expect(parsePins('[123, null, "ok"]')).toEqual(new Set(['ok']));
  });
});

describe('onboarding checklist', () => {
  it('computes empty, partial, and complete steps and hides sign-in when auth is disabled', () => {
    const empty = computeOnboardingSteps({
      hasRun: false,
      serverList: [],
      localEntries: [],
      authEnabled: true,
      signedIn: false,
    });
    expect(empty.map((s) => [s.id, s.done])).toEqual([
      ['run', false],
      ['save', false],
      ['fork', false],
      ['signin', false],
    ]);

    const partial = computeOnboardingSteps({
      hasRun: true,
      serverList: null,
      localEntries: [{ slug: 'abc' }],
      authEnabled: false,
      signedIn: false,
    });
    expect(partial.map((s) => [s.id, s.done])).toEqual([
      ['run', true],
      ['save', true],
      ['fork', false],
    ]);

    const complete = computeOnboardingSteps({
      hasRun: true,
      serverList: [bp({ slug: 'f1', forkedFrom: { slug: 'p1', rev: 1 } })],
      localEntries: [],
      authEnabled: true,
      signedIn: true,
    });
    expect(complete.every((s) => s.done)).toBe(true);
  });
});
