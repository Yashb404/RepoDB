import { ChevronDown, ChevronRight, FileCode2, History, Maximize2, Minimize2, Table2, WandSparkles } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatSql } from '../../core/format';
import { usePersistentNumber, type RunHistoryEntry } from '../../core/hooks';
import { sameInput } from '../../core/input';
import type { RunInput } from '../../core/runner/types';
import type { EngineApi } from '../../core/runner/useEngine';
import { toast } from '../../core/toast';
import { Button, Dialog, Menu, menuItemClasses, RelativeTime, ResizeHandle } from '../../ui';
import { SqlEditor } from '../SqlEditor';
import { Results, summarize } from './Results';
import { RunButton, RunStatus } from './RunControls';
import { extractCatalog, SchemaBrowser } from './SchemaBrowser';

type Field = keyof RunInput;

const FILES: { field: Field; name: string; label: string; hint: string }[] = [
  { field: 'schemaSql', name: 'schema.sql', label: 'Schema SQL', hint: 'Tables, indexes, types' },
  { field: 'seedSql', name: 'seed.sql', label: 'Seed SQL', hint: 'Rows to start with' },
  { field: 'querySql', name: 'query.sql', label: 'Query SQL', hint: 'What you want to know' },
];

const RESULTS_MIN = 120;
const RESULTS_MAX = 1200;
const EDITOR_MIN = 140;

type Props = {
  input: RunInput;
  onEdit: (field: Field, value: string) => void;
  engine: EngineApi;
  /** What the files are compared against for the "edited" dot (the loaded example or revision). */
  baseline?: RunInput | null;
  /** Extra sections for the left pane on wide screens (e.g. the examples list). */
  paneExtra?: ReactNode;
  readOnly?: boolean;
};

/**
 * The SQL workspace: three files in one large editor, Run, and a results panel that can be dragged taller.
 * All three editors stay mounted (each keeps its own undo history); only the selected one is shown.
 */
export function Workbench({ input, onEdit, engine, baseline, paneExtra, readOnly = false }: Props) {
  const { status, run, history, start, cancel } = engine;
  const [active, setActive] = useState<Field>('querySql');
  const [mobileTables, setMobileTables] = useState(false);
  const [tablesOpen, setTablesOpen] = useState(true);
  const [formatError, setFormatError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<RunHistoryEntry | null>(null);
  const formatTimer = useRef<number | null>(null);
  const [resultsHeight, setResultsHeight] = usePersistentNumber('repodb:results-height:v1', 300, RESULTS_MIN, RESULTS_MAX);
  const [maximized, setMaximized] = useState(false);
  const column = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const map: Record<string, Field> = { '1': 'schemaSql', '2': 'seedSql', '3': 'querySql' };
      const next = map[e.key];
      if (!next) return;
      e.preventDefault();
      setActive(next);
      setMobileTables(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (formatTimer.current !== null) window.clearTimeout(formatTimer.current);
    };
  }, []);

  const handleFormat = async () => {
    if (readOnly) return;
    const res = await formatSql(input[active]);
    if (res.ok) {
      setFormatError(null);
      onEdit(active, res.text);
      toast('SQL formatted', { tone: 'ok' });
      return;
    }
    setFormatError(res.message);
    if (formatTimer.current !== null) window.clearTimeout(formatTimer.current);
    formatTimer.current = window.setTimeout(() => setFormatError(null), 3000);
  };

  const applyHistoryEntry = (entry: RunHistoryEntry) => {
    onEdit('schemaSql', entry.input.schemaSql);
    onEdit('seedSql', entry.input.seedSql);
    onEdit('querySql', entry.input.querySql);
    setPendingRestore(null);
  };

  const selectHistoryEntry = (entry: RunHistoryEntry) => {
    if (readOnly) return;
    if (sameInput(input, entry.input)) return;
    const hasUnsaved = baseline ? !sameInput(input, baseline) : true;
    if (hasUnsaved) {
      setPendingRestore(entry);
    } else {
      applyHistoryEntry(entry);
    }
  };

  const runNow = () => void start(input);
  const activeFile = FILES.find((f) => f.field === active)!;
  const edited = (field: Field) => baseline != null && baseline[field] !== input[field];
  const lineCount = (field: Field) => (input[field] ? input[field].split('\n').length : 0);
  const catalog = extractCatalog(run);

  const columnBottom = () => column.current?.getBoundingClientRect().bottom ?? window.innerHeight;
  const maxResults = () => Math.max(RESULTS_MIN, (column.current?.clientHeight ?? 800) - EDITOR_MIN - 48);
  const summary = summarize(run);

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-surface lg:min-h-[560px] lg:flex-row">
      {/* Left pane on wide screens; a row of file tabs on phones. */}
      <div className="flex shrink-0 flex-col border-b border-border lg:w-56 lg:border-r lg:border-b-0 lg:bg-sidebar">
        <p className="hidden px-3 pt-3 pb-1.5 text-[11px] font-medium text-fg-subtle lg:block">Files</p>
        <div role="tablist" aria-label="SQL files" className="flex gap-1 overflow-x-auto p-1.5 lg:flex-col lg:gap-0.5 lg:px-2 lg:pt-0">
          {FILES.map((file) => {
            const selected = !mobileTables && file.field === active;
            return (
              <button
                key={file.field}
                type="button"
                role="tab"
                id={`file-tab-${file.field}`}
                aria-selected={selected}
                aria-controls={`file-panel-${file.field}`}
                onClick={() => {
                  setActive(file.field);
                  setMobileTables(false);
                }}
                className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors ${
                  selected ? 'bg-surface-3 text-fg lg:bg-surface-2' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                }`}
              >
                <FileCode2 size={15} aria-hidden="true" className={selected ? 'text-brand' : ''} />
                <span className="font-code text-[12.5px]">{file.name}</span>
                <span className="ml-auto hidden text-[11px] text-fg-subtle tabular-nums lg:inline">{lineCount(file.field)}</span>
                {edited(file.field) && <span title="Edited" aria-label="edited" className="size-1.5 rounded-full bg-warn" />}
              </button>
            );
          })}
          <button
            type="button"
            role="tab"
            aria-selected={mobileTables}
            onClick={() => setMobileTables(true)}
            className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors lg:hidden ${
              mobileTables ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
            }`}
          >
            <Table2 size={14} aria-hidden="true" className={mobileTables ? 'text-brand' : ''} />
            <span>Tables</span>
            {catalog && <span className="text-[11px] text-fg-subtle tabular-nums">{catalog.tables.length}</span>}
          </button>
        </div>

        <section aria-label="Tables" className="hidden border-t border-border lg:block">
          <button
            type="button"
            aria-expanded={tablesOpen}
            onClick={() => setTablesOpen((o) => !o)}
            className="flex w-full cursor-pointer items-center gap-1.5 px-3 pt-2.5 pb-1.5 text-left text-[11px] font-medium text-fg-subtle hover:text-fg"
          >
            {tablesOpen ? <ChevronDown size={12} aria-hidden="true" /> : <ChevronRight size={12} aria-hidden="true" />}
            <span>Tables</span>
            {catalog && <span className="ml-auto tabular-nums">{catalog.tables.length}</span>}
          </button>
          {tablesOpen && (
            <div className="max-h-56 overflow-y-auto">
              <SchemaBrowser run={run} />
            </div>
          )}
        </section>

        {paneExtra && <div className="hidden min-h-0 flex-1 overflow-y-auto border-t border-border lg:block">{paneExtra}</div>}
      </div>

      <div ref={column} className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-border px-3">
          <div className="min-w-0">
            <p className="truncate font-code text-[12.5px] text-fg">
              {activeFile.name}
              {edited(active) && <span className="ml-2 font-sans text-[11px] text-warn">edited</span>}
            </p>
          </div>
          <span className="hidden truncate text-xs text-fg-subtle sm:inline">{activeFile.hint}</span>
          {formatError && <span className="truncate text-xs text-danger">{formatError}</span>}
          <div className="ml-auto flex items-center gap-2">
            {!readOnly && (
              <button
                type="button"
                onClick={() => void handleFormat()}
                title="Format SQL (Shift+Alt+F)"
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-surface-2 px-2.5 text-xs text-fg-muted hover:text-fg"
              >
                <WandSparkles size={12} aria-hidden="true" />
                <span>Format</span>
              </button>
            )}
            <RunButton run={run} disabled={status.state === 'failed'} onRun={runNow} onStop={cancel} />
          </div>
        </div>

        {mobileTables && (
          <div className="h-[45dvh] shrink-0 overflow-y-auto p-2 lg:hidden">
            <SchemaBrowser run={run} />
          </div>
        )}

        <div
          className={`relative h-[45dvh] shrink-0 lg:h-auto lg:min-h-[140px] lg:flex-1 ${
            mobileTables ? 'hidden' : ''
          } ${maximized ? 'lg:hidden' : 'lg:block'}`}
        >
          {FILES.map((file) => (
            <div
              key={file.field}
              id={`file-panel-${file.field}`}
              role="tabpanel"
              aria-labelledby={`file-tab-${file.field}`}
              className={`absolute inset-0 ${file.field === active ? '' : 'invisible'}`}
            >
              <SqlEditor
                label={file.label}
                value={input[file.field]}
                readOnly={readOnly}
                onChange={(v) => onEdit(file.field, v)}
                onRun={runNow}
                onFormat={readOnly ? undefined : () => void handleFormat()}
              />
            </div>
          ))}
        </div>

        {!maximized && (
          <ResizeHandle
            label="Resize results"
            value={resultsHeight}
            min={RESULTS_MIN}
            max={RESULTS_MAX}
            onChange={(h) => setResultsHeight(Math.min(h, maxResults()))}
            fromPointer={(y) => columnBottom() - y}
            className="hidden lg:block"
          />
        )}

        <section
          aria-label="Results"
          style={{ ['--results-h' as string]: `${resultsHeight}px` }}
          className={`flex min-h-48 flex-col border-t border-border lg:min-h-0 lg:border-t-0 ${maximized ? 'lg:flex-1' : 'lg:h-[var(--results-h)] lg:shrink-0'}`}
        >
          <div className="flex h-10 shrink-0 items-center gap-3 border-b border-border px-3 text-xs">
            <span className="font-medium text-fg">Results</span>
            {summary && <span className="hidden text-fg-subtle sm:inline">{summary}</span>}
            <span className="ml-auto truncate text-fg-subtle" aria-live="polite">
              <RunStatus run={run} />
            </span>
            <Menu
              placement="above"
              trigger={
                <>
                  <History size={13} aria-hidden="true" />
                  <span>Run history</span>
                </>
              }
              triggerAriaLabel="Run history"
              triggerClassName="flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-fg-muted hover:bg-surface-2 hover:text-fg"
            >
              {(close) =>
                history.length === 0 ? (
                  <p className="px-2.5 py-1.5 text-xs text-fg-subtle">No runs in this tab yet.</p>
                ) : (
                  <div className="max-h-72 w-64 overflow-y-auto">
                    {history.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        role="menuitem"
                        disabled={readOnly}
                        className={`${menuItemClasses} justify-between`}
                        onClick={() => {
                          selectHistoryEntry(entry);
                          close();
                        }}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className={entry.ok ? 'text-ok' : 'text-danger'} aria-label={entry.ok ? 'succeeded' : 'failed'}>
                            {entry.ok ? '✓' : '✗'}
                          </span>
                          <span className="truncate text-xs text-fg">
                            <RelativeTime iso={entry.ranAt} />
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] text-fg-subtle tabular-nums">
                          {entry.rows} row{entry.rows === 1 ? '' : 's'} · {entry.totalMs.toFixed(0)} ms
                        </span>
                      </button>
                    ))}
                  </div>
                )
              }
            </Menu>
            <button
              type="button"
              onClick={() => setMaximized(!maximized)}
              aria-label={maximized ? 'Restore results size' : 'Maximize results'}
              title={maximized ? 'Restore' : 'Maximize'}
              className="hidden size-7 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg lg:inline-flex"
            >
              {maximized ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />}
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <Results run={run} />
          </div>
        </section>
      </div>

      <Dialog open={pendingRestore !== null} onClose={() => setPendingRestore(null)} title="Restore from run history?">
        <div className="space-y-4 text-[13px]">
          <p className="text-fg-muted">This will replace the current SQL in schema.sql, seed.sql, and query.sql with the selected run.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPendingRestore(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => pendingRestore && applyHistoryEntry(pendingRestore)}>
              Restore
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
