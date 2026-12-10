// Turns Postgres values into display strings. Runs in the worker, so the UI only
// ever receives strings and React renders them as escaped text.

export const MAX_ROWS = 1000; // per result set; keeps the DOM and postMessage small
export const MAX_CELL_CHARS = 1000;
export const MAX_RESULT_SETS = 20;

export function truncate(text: string): string {
  return text.length > MAX_CELL_CHARS ? `${text.slice(0, MAX_CELL_CHARS)}…` : text;
}

export function formatCell(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return truncate(value);
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  }
  if (value instanceof Uint8Array) {
    // bytea: show it the way psql does (\x + hex). Only convert what we will display.
    const bytes = value.subarray(0, MAX_CELL_CHARS / 2);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return truncate(`\\x${hex}${bytes.length < value.length ? '…' : ''}`);
  }
  // jsonb objects and Postgres arrays.
  return truncate(JSON.stringify(value, (_key, v: unknown) => (typeof v === 'bigint' ? v.toString() : v)));
}

// Postgres reports an error position as a 1-based character offset into the SQL it was given.
export function positionToLine(sql: string, position: string | undefined): number | null {
  const offset = Number(position);
  if (!Number.isInteger(offset) || offset < 1) return null;
  return sql.slice(0, offset - 1).split('\n').length;
}
