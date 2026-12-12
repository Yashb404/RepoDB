import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '../src/core/ownership';
import { listRecent, parseRecent, RECENT_KEY, RECENT_MAX, recordRecent, removeRecent } from '../src/core/recent';

describe('recent blueprints', () => {
  it('parses tolerantly and ignores malformed entries', () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent('{broken')).toEqual([]);
    expect(parseRecent(JSON.stringify([{ slug: 'abc', title: 'Bad', openedAt: 123 }, { slug: 's1', title: 'Ok', openedAt: '2026-12-12T00:00:00.000Z' }]))).toEqual([
      { slug: 's1', title: 'Ok', rev: 1, openedAt: '2026-12-12T00:00:00.000Z' },
    ]);
  });

  it('deduplicates, orders newest first, caps at 20, and removes on 404', () => {
    const storage = createMemoryStorage();
    for (let i = 1; i <= 25; i++) {
      recordRecent({ slug: `slug-${i}`, title: `Title ${i}`, rev: i }, storage);
    }
    const all = listRecent(storage);
    expect(all).toHaveLength(RECENT_MAX);
    expect(all[0]?.slug).toBe('slug-25');
    expect(all[RECENT_MAX - 1]?.slug).toBe('slug-6');

    // Re-opening slug-10 moves it to the top with updated rev without exceeding cap.
    recordRecent({ slug: 'slug-10', title: 'Title 10 v2', rev: 9 }, storage);
    const updated = listRecent(storage);
    expect(updated).toHaveLength(RECENT_MAX);
    expect(updated[0]).toMatchObject({ slug: 'slug-10', title: 'Title 10 v2', rev: 9 });
    expect(updated.filter((x) => x.slug === 'slug-10')).toHaveLength(1);

    removeRecent('slug-10', storage);
    expect(listRecent(storage).some((x) => x.slug === 'slug-10')).toBe(false);
    expect(JSON.parse(storage.getItem(RECENT_KEY)!)).toHaveLength(RECENT_MAX - 1);
  });
});
