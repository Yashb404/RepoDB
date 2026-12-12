import { describe, expect, it } from 'vitest';
import { blueprintPath, parseRoute } from '../src/core/route';

const SLUG = 'aB12_cD34-eF56gH78iJk';

describe('parseRoute', () => {
  it('matches landing, playground, dashboard, and account settings', () => {
    expect(parseRoute('/', '')).toEqual({ page: 'landing' });
    expect(parseRoute('/new', '')).toEqual({ page: 'playground', preset: null });
    expect(parseRoute('/new/', '?preset=window-ranking')).toEqual({ page: 'playground', preset: 'window-ranking' });
    expect(parseRoute('/local', '')).toEqual({ page: 'local' });
    expect(parseRoute('/local/', '')).toEqual({ page: 'local' });
    expect(parseRoute('/me', '')).toEqual({ page: 'dashboard' });
    expect(parseRoute('/me/', '')).toEqual({ page: 'dashboard' });
    expect(parseRoute('/me/proposals', '')).toEqual({ page: 'proposals' });
    expect(parseRoute('/me/proposals/', '')).toEqual({ page: 'proposals' });
    expect(parseRoute('/settings', '')).toEqual({ page: 'account' });
    expect(parseRoute('/settings/', '')).toEqual({ page: 'account' });
  });

  it('matches blueprint SQL, history, and settings tabs with optional ?rev=N', () => {
    expect(parseRoute(`/b/${SLUG}`, '')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'sql', rev: null });
    expect(parseRoute(`/b/${SLUG}/`, '?rev=3')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'sql', rev: 3 });
    expect(parseRoute(`/b/${SLUG}/history`, '')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'history', rev: null });
    expect(parseRoute(`/b/${SLUG}/history/`, '?rev=2')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'history', rev: 2 });
    expect(parseRoute(`/b/${SLUG}/compare`, '?base=1&head=3')).toEqual({
      page: 'blueprint',
      slug: SLUG,
      tab: 'compare',
      rev: null,
      base: 1,
      head: 3,
    });
    expect(parseRoute(`/b/${SLUG}/settings`, '')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'settings', rev: null });
  });

  it('rejects bad slugs, unknown paths, and invalid ?rev values', () => {
    expect(parseRoute('/b/short', '')).toEqual({ page: 'missing' });
    expect(parseRoute('/b/bad!char12345678901', '')).toEqual({ page: 'missing' });
    expect(parseRoute(`/b/${SLUG}/unknown`, '')).toEqual({ page: 'missing' });
    expect(parseRoute('/nope', '')).toEqual({ page: 'missing' });

    expect(parseRoute(`/b/${SLUG}`, '?rev=0')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'sql', rev: null });
    expect(parseRoute(`/b/${SLUG}`, '?rev=abc')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'sql', rev: null });
    expect(parseRoute(`/b/${SLUG}`, '?rev=-1')).toEqual({ page: 'blueprint', slug: SLUG, tab: 'sql', rev: null });
  });

  it('builds blueprint paths cleanly', () => {
    expect(blueprintPath(SLUG)).toBe(`/b/${SLUG}`);
    expect(blueprintPath(SLUG, 4)).toBe(`/b/${SLUG}?rev=4`);
    expect(blueprintPath(SLUG, undefined, 'history')).toBe(`/b/${SLUG}/history`);
    expect(blueprintPath(SLUG, undefined, 'settings')).toBe(`/b/${SLUG}/settings`);
  });
});
