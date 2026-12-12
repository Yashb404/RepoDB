import type { BlueprintSummary, MyBlueprint } from '@repodb/contract';
import { describe, expect, it } from 'vitest';
import {
  computeDashboardStats,
  computeOnboardingSteps,
  expiryProgress,
  filterDashboardItems,
  mergeDashboardItems,
  parseBlueprintLinkInput,
  parsePins,
  sortBlueprints,
  type DashboardItem,
} from '../src/core/dashboard';
import type { OwnedEntry } from '../src/core/ownership';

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
    lastMessage: '',
    ...overrides,
  };
}

function summary(overrides: Partial<BlueprintSummary> & { slug: string }): BlueprintSummary {
  return {
    title: overrides.slug,
    latestRev: 1,
    forkCount: 0,
    forkedFrom: null,
    openProposals: null,
    expiresAt: '2026-12-20T00:00:00.000Z',
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
    lastMessage: '',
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

  it('sorts by title alphabetically and keeps pinned rows first', () => {
    const a = bp({ slug: 'a', title: 'zeta' });
    const b = bp({ slug: 'b', title: 'Alpha' });
    const c = bp({ slug: 'c', title: 'beta' });
    expect(sortBlueprints([a, b, c], 'title').map((x) => x.slug)).toEqual(['b', 'c', 'a']);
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

describe('dashboard v2 helpers', () => {
  it('merges account and browser blueprints, marking duplicates as both and isolating expired local keys', () => {
    const accOnly = bp({ slug: 'acc-only', title: 'Account' });
    const shared = bp({ slug: 'shared-1', title: 'Shared' });
    const browserOnly = summary({ slug: 'brow-1', title: 'Browser Only', latestRev: 3, lastMessage: 'add idx' });
    const expired: { slug: string } & OwnedEntry = {
      slug: 'dead-1',
      token: 'x'.repeat(43),
      title: 'Expired Key',
      savedAt: '2026-12-01T00:00:00.000Z',
    };
    const localEntries: ({ slug: string } & OwnedEntry)[] = [
      { slug: 'shared-1', token: 'a'.repeat(43), title: 'Shared', savedAt: '2026-12-10T00:00:00.000Z' },
      { slug: 'brow-1', token: 'b'.repeat(43), title: 'Browser Only', savedAt: '2026-12-11T00:00:00.000Z' },
      expired,
    ];

    const merged = mergeDashboardItems([accOnly, shared], [shared, browserOnly], localEntries, true);
    expect(merged.items.map((i) => ({ slug: i.slug, source: i.source, hasKey: i.hasKey }))).toEqual([
      { slug: 'acc-only', source: 'account', hasKey: false },
      { slug: 'shared-1', source: 'both', hasKey: true },
      { slug: 'brow-1', source: 'browser', hasKey: true },
    ]);
    expect(merged.staleEntries.map((e) => e.slug)).toEqual(['dead-1']);
  });

  it('computes totals and this-week counts', () => {
    const now = Date.parse('2026-12-12T12:00:00.000Z');
    const items: DashboardItem[] = [
      {
        ...bp({
          slug: 'recent-1',
          latestRev: 3,
          forkCount: 2,
          openProposals: 1,
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-12T10:00:00.000Z',
          expiresAt: '2026-12-14T00:00:00.000Z',
        }),
        source: 'both',
        hasKey: true,
      },
      {
        ...summary({
          slug: 'old-1',
          latestRev: 4,
          forkCount: 0,
          openProposals: null,
          createdAt: '2026-11-01T00:00:00.000Z',
          updatedAt: '2026-11-02T00:00:00.000Z',
          expiresAt: '2027-01-01T00:00:00.000Z',
        }),
        source: 'browser',
        hasKey: true,
      },
    ];

    const stats = computeDashboardStats(items, now);
    expect(stats.blueprints).toBe(2);
    expect(stats.blueprintsThisWeek).toBe(1);
    expect(stats.revisions).toBe(7);
    expect(stats.updatedThisWeek).toBe(1);
    expect(stats.forks).toBe(2);
    expect(stats.openProposals).toBe(1);
    expect(stats.expiringThisWeek).toBe(1);
  });

  it('computes expiry progress fraction and tone thresholds', () => {
    const created = '2026-12-01T00:00:00.000Z';
    const expires = '2026-12-11T00:00:00.000Z';
    expect(expiryProgress(created, expires, Date.parse('2026-12-06T00:00:00.000Z'))).toMatchObject({
      usedFraction: 0.5,
      tone: 'neutral',
    });
    expect(expiryProgress(created, expires, Date.parse('2026-12-10T12:00:00.000Z')).tone).toBe('warn');
    expect(expiryProgress(created, expires, Date.parse('2026-12-10T23:30:00.000Z')).tone).toBe('danger');
  });

  it('filters by segmented tab and search query', () => {
    const now = Date.parse('2026-12-12T12:00:00.000Z');
    const items: DashboardItem[] = [
      { ...bp({ slug: 'a', title: 'Alpha', forkedFrom: { slug: 'p', rev: 1 }, openProposals: 0, expiresAt: '2026-12-30T00:00:00.000Z' }), source: 'account', hasKey: false },
      { ...bp({ slug: 'b', title: 'Beta', forkedFrom: null, openProposals: 2, expiresAt: '2026-12-13T00:00:00.000Z' }), source: 'account', hasKey: false },
    ];
    expect(filterDashboardItems(items, { filter: 'all', search: '', now }).map((x) => x.slug)).toEqual(['a', 'b']);
    expect(filterDashboardItems(items, { filter: 'forks', search: '', now }).map((x) => x.slug)).toEqual(['a']);
    expect(filterDashboardItems(items, { filter: 'proposals', search: '', now }).map((x) => x.slug)).toEqual(['b']);
    expect(filterDashboardItems(items, { filter: 'expiring', search: '', now }).map((x) => x.slug)).toEqual(['b']);
    expect(filterDashboardItems(items, { filter: 'all', search: 'bet', now }).map((x) => x.slug)).toEqual(['b']);
  });

  it('parses full URLs, paths, and bare slugs for Open a link', () => {
    const valid = 'AbCdEfGhIjKlMnOpQrStU';
    expect(parseBlueprintLinkInput(valid)).toBe(valid);
    expect(parseBlueprintLinkInput(`  /b/${valid}/compare?base=1&head=2  `)).toBe(valid);
    expect(parseBlueprintLinkInput(`https://repodb.example.com/b/${valid}?rev=3`)).toBe(valid);
    expect(parseBlueprintLinkInput('https://repodb.example.com/not-a-blueprint')).toBeNull();
    expect(parseBlueprintLinkInput('not valid')).toBeNull();
  });
});
