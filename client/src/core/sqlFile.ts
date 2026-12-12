import { MAX_CHARS } from '@repodb/contract';
import type { RunInput } from './runner/types';
import { scanInput, type FieldFinding } from './secrets';

const MARKERS = {
  schema: '-- @repodb schema',
  seed: '-- @repodb seed',
  query: '-- @repodb query',
} as const;

export function sqlFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'blueprint'}.sql`;
}

export function toSqlFile(input: RunInput, title: string, date = new Date()): string {
  const cleanTitle = (title || 'Untitled').replace(/[\r\n]+/g, ' ').trim() || 'Untitled';
  const day = date.toISOString().slice(0, 10);
  return [
    `-- RepoDB blueprint: ${cleanTitle}`,
    `-- Exported: ${day}`,
    MARKERS.schema,
    input.schemaSql,
    MARKERS.seed,
    input.seedSql,
    MARKERS.query,
    input.querySql,
  ].join('\n');
}

export type ParseSqlFileResult =
  | { ok: true; input: RunInput; note?: string; findings: FieldFinding[] }
  | { ok: false; message: string };

const FIELD_LIMITS: { key: keyof RunInput; label: string; max: number }[] = [
  { key: 'schemaSql', label: 'schema.sql', max: MAX_CHARS.schemaSql },
  { key: 'seedSql', label: 'seed.sql', max: MAX_CHARS.seedSql },
  { key: 'querySql', label: 'query.sql', max: MAX_CHARS.querySql },
];

export function fromSqlFile(raw: string): ParseSqlFileResult {
  const normalized = raw.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  const positions: { section: keyof RunInput; line: number }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line === MARKERS.schema) positions.push({ section: 'schemaSql', line: i });
    else if (line === MARKERS.seed) positions.push({ section: 'seedSql', line: i });
    else if (line === MARKERS.query) positions.push({ section: 'querySql', line: i });
  }

  let input: RunInput;
  let note: string | undefined;

  if (positions.length === 0) {
    input = { schemaSql: normalized, seedSql: '', querySql: '' };
    note = 'No @repodb markers found; imported into schema.sql.';
  } else {
    input = { schemaSql: '', seedSql: '', querySql: '' };
    for (let i = 0; i < positions.length; i++) {
      const start = positions[i]!.line + 1;
      const end = i + 1 < positions.length ? positions[i + 1]!.line : lines.length;
      input[positions[i]!.section] = lines.slice(start, end).join('\n');
    }
  }

  for (const { key, label, max } of FIELD_LIMITS) {
    if (input[key].length > max) {
      return {
        ok: false,
        message: `Imported SQL exceeds the ${max.toLocaleString()}-character limit for ${label}.`,
      };
    }
  }

  const findings = scanInput(input);
  return note ? { ok: true, input, note, findings } : { ok: true, input, findings };
}

export function downloadSqlFile(input: RunInput, title: string): void {
  const blob = new Blob([toSqlFile(input, title)], { type: 'text/sql;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sqlFilename(title);
  a.click();
  URL.revokeObjectURL(url);
}

type StagedImport = { input: RunInput; note?: string; findings: FieldFinding[] };
let pendingSqlImport: StagedImport | null = null;

export function stagePendingSqlImport(next: StagedImport): void {
  pendingSqlImport = next;
}

export function consumePendingSqlImport(): StagedImport | null {
  const current = pendingSqlImport;
  pendingSqlImport = null;
  return current;
}
