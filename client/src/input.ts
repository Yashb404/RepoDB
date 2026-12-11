import type { RunInput } from './runner/types';

export const EMPTY_INPUT: RunInput = { schemaSql: '', seedSql: '', querySql: '' };

/** Just the three SQL panes of anything that has them (a preset, a blueprint). */
export const pickInput = ({ schemaSql, seedSql, querySql }: RunInput): RunInput => ({ schemaSql, seedSql, querySql });

export const sameInput = (a: RunInput, b: RunInput) =>
  a.schemaSql === b.schemaSql && a.seedSql === b.seedSql && a.querySql === b.querySql;
