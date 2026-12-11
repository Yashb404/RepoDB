import type { SqlField } from '@repodb/contract';
import { structuredPatch } from 'diff';
import type { RunInput } from './runner/types';

export type DiffLineKind = 'add' | 'del' | 'ctx';

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
  oldNo: number | null;
  newNo: number | null;
}

export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: DiffLine[];
}

export interface FieldDiff {
  field: SqlField;
  added: number;
  removed: number;
  hunks: Hunk[];
}

export interface InputDiff {
  fields: FieldDiff[];
  added: number;
  removed: number;
}

const FIELDS: SqlField[] = ['schemaSql', 'seedSql', 'querySql'];

function normalizeSql(sql: string): string {
  const lf = sql.replace(/\r\n/g, '\n');
  return lf === '' || lf.endsWith('\n') ? lf : `${lf}\n`;
}

export function diffInputs(base: RunInput, head: RunInput, context = 3): InputDiff {
  let totalAdded = 0;
  let totalRemoved = 0;

  const fields: FieldDiff[] = FIELDS.map((field) => {
    const patch = structuredPatch(field, field, normalizeSql(base[field]), normalizeSql(head[field]), undefined, undefined, {
      context,
    });

    let added = 0;
    let removed = 0;
    const hunks: Hunk[] = patch.hunks.map((h) => {
      let oldNo = h.oldStart;
      let newNo = h.newStart;
      const lines: DiffLine[] = [];

      for (const raw of h.lines) {
        if (raw.startsWith('\\')) continue;
        const prefix = raw[0];
        const text = raw.slice(1);
        if (prefix === '+') {
          added++;
          lines.push({ kind: 'add', text, oldNo: null, newNo: newNo++ });
        } else if (prefix === '-') {
          removed++;
          lines.push({ kind: 'del', text, oldNo: oldNo++, newNo: null });
        } else {
          lines.push({ kind: 'ctx', text, oldNo: oldNo++, newNo: newNo++ });
        }
      }

      return { oldStart: h.oldStart, oldLines: h.oldLines, newStart: h.newStart, newLines: h.newLines, lines };
    });

    totalAdded += added;
    totalRemoved += removed;
    return { field, added, removed, hunks };
  });

  return { fields, added: totalAdded, removed: totalRemoved };
}
