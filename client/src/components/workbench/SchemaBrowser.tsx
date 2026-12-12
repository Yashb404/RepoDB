import { ChevronDown, ChevronRight, KeyRound, Table2 } from 'lucide-react';
import { useState } from 'react';
import type { Catalog, CatalogTable } from '../../core/runner/types';
import type { RunState } from '../../core/runner/useEngine';

function pkColumns(table: CatalogTable): Set<string> {
  const out = new Set<string>();
  for (const c of table.constraints) {
    const match = /^PRIMARY KEY \((.+)\)$/.exec(c);
    if (!match) continue;
    for (const part of match[1]!.split(',')) {
      out.add(part.trim().replace(/^"|"$/g, ''));
    }
  }
  return out;
}

export function extractCatalog(run: RunState): Catalog | null {
  if (run.state !== 'finished') return null;
  if ('catalog' in run.result && run.result.catalog) return run.result.catalog;
  return null;
}

export function SchemaBrowser({ run }: { run: RunState }) {
  const catalog = extractCatalog(run);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  if (!catalog) {
    return <p className="px-3 py-2 text-xs text-fg-subtle">Run to see tables</p>;
  }
  if (catalog.tables.length === 0) {
    return <p className="px-3 py-2 text-xs text-fg-subtle">No tables in public</p>;
  }

  return (
    <ul className="space-y-1 px-2 pb-2">
      {catalog.tables.map((table) => {
        const expanded = toggled[table.name] ?? true;
        const pks = pkColumns(table);
        return (
          <li key={table.name} className="rounded-md border border-border/60 bg-surface/60">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setToggled((prev) => ({ ...prev, [table.name]: !expanded }))}
              className="flex w-full cursor-pointer items-center gap-1.5 px-2 py-1.5 text-left text-xs text-fg hover:bg-surface-2"
            >
              {expanded ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
              <Table2 size={13} aria-hidden="true" className="text-brand" />
              <span className="min-w-0 flex-1 truncate font-code">{table.name}</span>
              <span className="text-[11px] text-fg-subtle tabular-nums">{table.columns.length}</span>
            </button>

            {expanded && (
              <div className="space-y-1.5 border-t border-border/60 px-2.5 py-2 text-[11px]">
                <ul className="space-y-1">
                  {table.columns.map((col) => (
                    <li key={col.name} className="flex items-center gap-1.5 text-fg-muted">
                      <span className="min-w-0 truncate font-code text-fg">{col.name}</span>
                      {pks.has(col.name) && (
                        <span
                          title="Primary key"
                          className="inline-flex items-center gap-0.5 rounded bg-brand/15 px-1 py-px text-[10px] font-medium text-brand-fg"
                        >
                          <KeyRound size={9} aria-hidden="true" />
                          PK
                        </span>
                      )}
                      {col.nullable && (
                        <span title="Nullable" className="text-fg-subtle">
                          ?
                        </span>
                      )}
                      <span className="ml-auto truncate font-code text-[10.5px] text-fg-subtle">{col.type}</span>
                    </li>
                  ))}
                </ul>
                {table.indexes.length > 0 && (
                  <div className="border-t border-border/50 pt-1.5">
                    <p className="mb-1 text-[10px] font-medium tracking-wide text-fg-subtle uppercase">Indexes</p>
                    <ul className="space-y-0.5 font-code text-[10.5px] text-fg-subtle">
                      {table.indexes.map((def, idx) => (
                        <li key={idx} className="truncate" title={def}>
                          {def.replace(/^CREATE (?:UNIQUE )?INDEX (\S+) ON \S+ /, '$1 ')}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
