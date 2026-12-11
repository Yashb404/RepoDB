import { scan, type Severity } from '@repodb/scanner';
import type { SqlField } from './api';
import type { RunInput } from './runner/types';

// The same scanner the server enforces with, run before upload so the user hears about a
// secret before it leaves the browser. The server still checks: this is an early warning.

export type FieldFinding = { field: SqlField; rule: string; line: number; severity: Severity };

export const FIELD_LABEL: Record<SqlField, string> = { schemaSql: 'Schema', seedSql: 'Seed', querySql: 'Query' };

const FIELDS: SqlField[] = ['schemaSql', 'seedSql', 'querySql'];

export function scanInput(input: RunInput): FieldFinding[] {
  return FIELDS.flatMap((field) => scan(input[field]).map((f) => ({ field, rule: f.rule, line: f.line, severity: f.severity })));
}
