import { describe, expect, it } from 'vitest';
import { appendRunHistory, makeRunHistoryEntry, MAX_RUN_HISTORY } from '../src/core/hooks/useRunHistory';

describe('runHistory', () => {
  it('prepends newest entries first and caps history at 10 runs', () => {
    let list = [] as ReturnType<typeof makeRunHistoryEntry>[];
    for (let i = 1; i <= 13; i++) {
      const entry = makeRunHistoryEntry(
        { schemaSql: '', seedSql: '', querySql: `SELECT ${i};` },
        {
          ok: true,
          timings: { schema: 1, seed: 2, query: i },
          results: [{ command: 'SELECT', columns: ['n'], rows: [[String(i)]], totalRows: 1, affectedRows: null }],
          totalSets: 1,
          catalog: { tables: [] },
        },
        `2026-12-12T00:00:${String(i).padStart(2, '0')}.000Z`,
      );
      list = appendRunHistory(list, entry);
    }

    expect(MAX_RUN_HISTORY).toBe(10);
    expect(list).toHaveLength(10);
    expect(list[0]!.input.querySql).toBe('SELECT 13;');
    expect(list[9]!.input.querySql).toBe('SELECT 4;');
  });
});
