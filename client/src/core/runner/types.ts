// Shapes shared by the runner core, the Web Worker and the React UI.
// Everything here survives postMessage: plain strings, numbers, arrays, objects.

export type RunInput = { schemaSql: string; seedSql: string; querySql: string };

export const PHASES = ['schema', 'seed', 'query'] as const;
export type Phase = (typeof PHASES)[number];

export type ResultSet = {
  command: string | null; // "SELECT", "CREATE INDEX", ... when Postgres reports it
  columns: string[];
  rows: (string | null)[][]; // already formatted for display, capped at MAX_ROWS
  totalRows: number; // before the cap
  affectedRows: number | null;
};

export type RunError = {
  phase: Phase | 'engine'; // 'engine' = Postgres itself failed to start or crashed
  message: string;
  code: string | null; // SQLSTATE, e.g. 42703
  detail: string | null;
  hint: string | null;
  line: number | null; // 1-based line inside the failing pane
};

export type Timings = Partial<Record<Phase, number>>;

export type CatalogColumn = {
  name: string;
  type: string;
  nullable: boolean;
  default: string | null;
};

export type CatalogTable = {
  name: string;
  columns: CatalogColumn[];
  constraints: string[];
  indexes: string[];
};

export type Catalog = {
  tables: CatalogTable[];
};

export type RunOutcome =
  | { ok: true; timings: Timings; results: ResultSet[]; totalSets: number; catalog: Catalog }
  | { ok: false; timings: Timings; error: RunError; catalog?: Catalog };
