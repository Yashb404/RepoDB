import type { ResultSet } from './runner/types';

function csvField(value: string | null): string {
  if (value === null) return '';
  if (/[,"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function toCsv(set: ResultSet): string {
  const lines = [set.columns.map(csvField).join(',')];
  for (const row of set.rows) {
    lines.push(row.map(csvField).join(','));
  }
  return lines.join('\r\n');
}

function mdCell(value: string | null): string {
  if (value === null) return 'NULL';
  return value.replace(/\|/g, '\\|').replace(/\r\n|\r|\n/g, '<br>');
}

export function toMarkdown(set: ResultSet): string {
  const header = `| ${set.columns.map(mdCell).join(' | ')} |`;
  const sep = `| ${set.columns.map(() => '---').join(' | ')} |`;
  const body = set.rows.map((row) => `| ${row.map(mdCell).join(' | ')} |`);
  const table = [header, sep, ...body].join('\n');
  if (set.totalRows > set.rows.length) {
    return `${table}\n\n_${set.rows.length} of ${set.totalRows} rows shown_`;
  }
  return table;
}
