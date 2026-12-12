import { MAX_CHARS } from '@repodb/contract';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  History,
  Maximize2,
  Minimize2,
  PanelRight,
  Table2,
  WandSparkles,
} from 'lucide-react';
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
import { formatMs, RunButton, RunStatus } from './RunControls';
import { extractCatalog, SchemaBrowser } from './SchemaBrowser';

type Field = keyof RunInput;
type PhoneTab = 'files' | 'editor' | 'results' | 'inspector';
type InspectorTab = 'run' | 'history' | 'share';

const FILES: { field: Field; order: number; name: string; label: string; limit: number }[] = [
  { field: 'schemaSql', order: 1, name: 'schema.sql', label: 'Schema SQL', limit: MAX_CHARS.schemaSql },
  { field: 'seedSql', order: 2, name: 'seed.sql', label: 'Seed SQL', limit: MAX_CHARS.seedSql },
  { field: 'querySql', order: 3, name: 'query.sql', label: 'Query SQL', limit: MAX_CHARS.querySql },
];

const RESULTS_MIN = 120;
const RESULTS_MAX = 1200;
const EDITOR_MIN = 140;
const FILES_MIN = 180;
const FILES_MAX = 320;
const INSPECTOR_MIN = 224;
const INSPECTOR_MAX = 360;
const INSPECTOR_KEY = 'repodb:inspector-collapsed:v1';

function readInspectorDefault(): boolean {
  try {
    const raw = window.localStorage.getItem(INSPECTOR_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return window.innerWidth < 1280;
  } catch {
    return false;
  }
}

type Props = {
  input: RunInput;
  onEdit: (field: Field, value: string) => void;
  engine: EngineApi;
  /** What the files are compared against for the "edited" dot (the loaded example or revision). */
  baseline?: RunInput | null;
  readOnly?: boolean;
  toolbarLeft?: ReactNode;
  toolbarRight?: ReactNode;
  inspectorShare?: ReactNode;
};

/**
 * IDE-style SQL workbench:
 * - Top toolbar (optional title/status + Format, Run, Save/actions, Inspector toggle)
 * - Left: resizable file list 1/2/3 + Tables schema browser
 * - Centre: all 3 CodeMirror editors (visibility:hidden preserves undo history) + resizable Results
 * - Right (resizable, collapsible): Run timing chart, History, Share
 * - Bottom 24px status bar: engine state/version, cursor Ln/Col, file size vs limit, last run time
 * - Phone (<1024px): Files · Editor · Results · Inspector tabs + floating bottom-right Run button
 */
export function Workbench({
  input,
  onEdit,
  engine,
  baseline,
  readOnly = false,
  toolbarLeft,
  toolbarRight,
  inspectorShare,
}: Props) {
  const { status, run, history, start, cancel } = engine;
  const [active, setActive] = useState<Field>('querySql');
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('editor');
  const [tablesOpen, setTablesOpen] = useState(true);
  const [inspectorCollapsed, setInspectorCollapsed] = useState<boolean>(readInspectorDefault);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('run');
  const [cursor, setCursor] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [formatError, setFormatError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<RunHistoryEntry | null>(null);
  const formatTimer = useRef<number | null>(null);
  const [resultsHeight, setResultsHeight] = usePersistentNumber('repodb:results-height:v1', 300, RESULTS_MIN, RESULTS_MAX);
  const [filesWidth, setFilesWidth] = usePersistentNumber('repodb:files-width:v1', 240, FILES_MIN, FILES_MAX);
  const [inspectorWidth, setInspectorWidth] = usePersistentNumber(
    'repodb:inspector-width:v1',
    300,
    INSPECTOR_MIN,
    INSPECTOR_MAX,
  );
  const [maximized, setMaximized] = useState(false);
  const column = useRef<HTMLDivElement>(null);
  const workspaceRow = useRef<HTMLDivElement>(null);

  const toggleInspector = () => {
    setInspectorCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(INSPECTOR_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const map: Record<string, Field> = { '1': 'schemaSql', '2': 'seedSql', '3': 'querySql' };
      const next = map[e.key];
      if (!next) return;
      e.preventDefault();
      setActive(next);
      setPhoneTab('editor');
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

  const columnBottom = () => column.current?.getBoundingClientRect().bottom ?? 0;
  const maxResults = () => Math.max(RESULTS_MIN, (column.current?.clientHeight ?? 600) - EDITOR_MIN);
  const runNow = () => start(input);
  const runFromPhone = () => {
    setPhoneTab('results');
    start(input);
  };
  const edited = (field: Field) => (baseline ? input[field] !== baseline[field] : false);
  const activeFile = FILES.find((f) => f.field === active)!;
  const summary = summarize(run);
  const hasCatalog = extractCatalog(run) !== null;
  const activeBytes = new TextEncoder().encode(input[active]).length;
  const limitBytes = activeFile.limit;
  const over80Pct = activeBytes >= limitBytes * 0.8;
  const lastRunEntry = history[0] ?? null;

  return (
    <div className="flex min-h-[600px] flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface lg:h-[calc(100dvh-5.5rem)] lg:min-h-[480px]">
      {/* Top toolbar */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {toolbarLeft ?? (
            <p className="truncate font-code text-[12.5px] text-fg">
              {activeFile.name}
              {edited(active) && <span className="ml-2 font-sans text-[11px] text-warn">edited</span>}
            </p>
          )}
          {formatError && <span className="truncate text-xs text-danger">{formatError}</span>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!readOnly && (
            <button
              type="button"
              onClick={() => void handleFormat()}
              title="Format SQL (Shift+Alt+F)"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 text-xs text-fg-muted hover:text-fg"
            >
              <WandSparkles size={13} aria-hidden="true" />
              <span className="hidden sm:inline">Format</span>
            </button>
          )}
          <div className="hidden lg:block">
            <RunButton run={run} disabled={status.state === 'failed'} onRun={runNow} onStop={cancel} />
          </div>
          {toolbarRight}
          <button
            type="button"
            onClick={toggleInspector}
            aria-label={inspectorCollapsed ? 'Open inspector' : 'Close inspector'}
            aria-pressed={!inspectorCollapsed}
            title={inspectorCollapsed ? 'Open inspector' : 'Close inspector'}
            className="hidden size-8 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg lg:inline-flex"
          >
            <PanelRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Phone top tabs (<1024px) */}
      <div role="tablist" aria-label="Workspace sections" className="flex items-center gap-1 border-b border-border px-2 py-1.5 lg:hidden">
        {(
          [
            { id: 'files', label: 'Files' },
            { id: 'editor', label: 'Editor' },
            { id: 'results', label: 'Results' },
            { id: 'inspector', label: 'Inspector' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={phoneTab === tab.id}
            onClick={() => setPhoneTab(tab.id)}
            className={`flex-1 cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
              phoneTab === tab.id ? 'bg-surface-2 text-fg' : 'text-fg-muted hover:text-fg'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main 3-column IDE area */}
      <div ref={workspaceRow} className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left pane: Files + Tables (resizable on desktop) */}
        <aside
          aria-label="Files"
          style={{ width: `${filesWidth}px` }}
          className={`shrink-0 flex-col border-border bg-sidebar lg:flex lg:border-r ${
            phoneTab === 'files' ? 'flex flex-1 overflow-y-auto' : 'hidden'
          }`}
        >
          <div role="tablist" aria-label="SQL files" className="flex flex-col gap-0.5 p-2">
            {FILES.map((file) => {
              const isSelected = active === file.field;
              const lines = input[file.field].split('\n').length;
              return (
                <button
                  key={file.field}
                  id={`file-tab-${file.field}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`file-panel-${file.field}`}
                  onClick={() => {
                    setActive(file.field);
                    setPhoneTab('editor');
                  }}
                  className={`flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] transition-colors ${
                    isSelected ? 'bg-surface-2 font-medium text-fg' : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg'
                  }`}
                >
                  <span className="w-3 text-[11px] text-fg-subtle tabular-nums">{file.order}</span>
                  <FileCode2 size={14} aria-hidden="true" className={isSelected ? 'text-brand' : 'text-fg-subtle'} />
                  <span className="min-w-0 flex-1 truncate font-code text-[12.5px]">{file.name}</span>
                  {edited(file.field) && <span title="Edited" aria-label="edited" className="size-1.5 rounded-full bg-warn" />}
                  <span className="text-[11px] text-fg-subtle tabular-nums">{lines}</span>
                </button>
              );
            })}
          </div>

          {hasCatalog && (
            <div role="region" aria-label="Tables" className="mt-1 flex min-h-0 flex-1 flex-col border-t border-border">
              <button
                type="button"
                aria-expanded={tablesOpen}
                onClick={() => setTablesOpen((o) => !o)}
                className="flex w-full shrink-0 cursor-pointer items-center gap-1.5 px-3 py-2 text-left text-xs font-medium text-fg-muted hover:bg-surface-2/50 hover:text-fg"
              >
                {tablesOpen ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
                <Table2 size={13} aria-hidden="true" className="text-brand" />
                <span>Tables</span>
              </button>
              {tablesOpen && (
                <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
                  <SchemaBrowser run={run} />
                </div>
              )}
            </div>
          )}
        </aside>
        <ResizeHandle
          label="Resize files pane"
          orientation="vertical"
          value={filesWidth}
          min={FILES_MIN}
          max={FILES_MAX}
          onChange={setFilesWidth}
          fromPointer={(x) => x - (workspaceRow.current?.getBoundingClientRect().left ?? x)}
          className="hidden lg:block"
        />

        {/* Centre: Editor + Results */}
        <div
          ref={column}
          className={`min-h-0 min-w-0 flex-1 flex-col ${
            phoneTab === 'editor' || phoneTab === 'results' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div
            className={`relative min-h-[260px] flex-1 lg:min-h-[140px] ${
              phoneTab === 'results' ? 'hidden lg:block' : ''
            } ${maximized ? 'lg:hidden' : ''}`}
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
                  onCursorChange={file.field === active ? setCursor : undefined}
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
            className={`min-h-48 flex-col border-t border-border lg:min-h-0 lg:border-t-0 ${
              phoneTab === 'results' ? 'flex flex-1' : 'hidden lg:flex'
            } ${maximized ? 'lg:flex-1' : 'lg:h-[var(--results-h)] lg:shrink-0'}`}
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
                    <p className="px-2.5 py-1.5 text-xs text-fg-subtle">No runs yet.</p>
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

        {!inspectorCollapsed && (
          <ResizeHandle
            label="Resize inspector pane"
            orientation="vertical"
            value={inspectorWidth}
            min={INSPECTOR_MIN}
            max={INSPECTOR_MAX}
            onChange={setInspectorWidth}
            reverse
            fromPointer={(x) => (workspaceRow.current?.getBoundingClientRect().right ?? x) - x}
            className="hidden lg:block"
          />
        )}

        {/* Right Inspector (resizable and collapsible) */}
        <aside
          aria-label="Inspector"
          style={{ width: `${inspectorWidth}px` }}
          className={`shrink-0 flex-col border-border bg-sidebar lg:border-l ${
            phoneTab === 'inspector' ? 'flex flex-1 overflow-y-auto' : inspectorCollapsed ? 'hidden' : 'hidden lg:flex'
          }`}
        >
          <div role="tablist" aria-label="Inspector tabs" className="flex shrink-0 items-center gap-1 border-b border-border p-2">
            {(
              [
                { id: 'run', label: 'Run' },
                { id: 'history', label: 'History' },
                ...(inspectorShare ? [{ id: 'share' as const, label: 'Share' }] : []),
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={inspectorTab === t.id}
                onClick={() => setInspectorTab(t.id)}
                className={`flex-1 cursor-pointer rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                  inspectorTab === t.id ? 'bg-surface-2 text-fg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 text-xs">
            {inspectorTab === 'run' && <InspectorRunView run={run} />}
            {inspectorTab === 'history' && (
              history.length === 0 ? (
                <p className="text-fg-subtle">No runs yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {history.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => selectHistoryEntry(entry)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-left hover:bg-surface-2 disabled:cursor-default"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className={entry.ok ? 'text-ok' : 'text-danger'}>{entry.ok ? '✓' : '✗'}</span>
                          <span className="truncate text-fg">
                            <RelativeTime iso={entry.ranAt} />
                          </span>
                        </span>
                        <span className="shrink-0 text-fg-subtle tabular-nums">
                          {entry.rows} row{entry.rows === 1 ? '' : 's'} · {entry.totalMs.toFixed(0)} ms
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            )}
            {inspectorTab === 'share' && inspectorShare}
          </div>
        </aside>
      </div>

      {/* Bottom 24px status bar */}
      <footer
        aria-label="Workspace status"
        className="flex h-6 shrink-0 items-center gap-4 border-t border-border bg-surface px-3 text-[11px] text-fg-subtle tabular-nums"
      >
        <span>
          {status.state === 'ready'
            ? `Postgres ${status.version}`
            : status.state === 'booting'
              ? 'Postgres booting…'
              : 'Postgres failed'}
        </span>
        <span>
          Ln {cursor.line}, Col {cursor.col}
        </span>
        <span className={over80Pct ? 'font-medium text-warn' : ''}>
          {activeFile.name} {(activeBytes / 1024).toFixed(1)} / {(limitBytes / 1024).toFixed(0)} KB
        </span>
        {lastRunEntry && (
          <span className="ml-auto hidden sm:inline">
            Ran <RelativeTime iso={lastRunEntry.ranAt} />
          </span>
        )}
      </footer>

      {/* Phone floating Run button */}
      <div className="fixed right-4 bottom-4 z-30 shadow-lg lg:hidden">
        <RunButton run={run} disabled={status.state === 'failed'} onRun={runFromPhone} onStop={cancel} />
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

function InspectorRunView({ run }: { run: EngineApi['run'] }) {
  if (run.state === 'idle') return <p className="text-fg-subtle">No run output yet.</p>;
  if (run.state === 'running') return <p className="text-brand-fg">Running query…</p>;
  const { result } = run;
  if ('cancelled' in result) return <p className="text-fg-subtle">Stopped.</p>;

  const entries = Object.entries(result.timings).filter(([, ms]) => ms !== undefined) as [string, number][];
  const maxMs = Math.max(1, ...entries.map(([, ms]) => ms));
  const totalRows = result.ok ? result.results.reduce((s, r) => s + r.totalRows, 0) : 0;

  return (
    <div className="space-y-4">
      {result.ok && (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-border bg-surface p-2">
            <p className="text-[11px] text-fg-subtle">Statements</p>
            <p className="mt-0.5 text-base font-semibold text-fg tabular-nums">{result.totalSets}</p>
          </div>
          <div className="rounded-md border border-border bg-surface p-2">
            <p className="text-[11px] text-fg-subtle">Rows</p>
            <p className="mt-0.5 text-base font-semibold text-fg tabular-nums">{totalRows.toLocaleString()}</p>
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-fg-muted">Phase timings</p>
          <div className="space-y-2">
            {entries.map(([phase, ms]) => (
              <div key={phase} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-code text-fg">{phase}</span>
                  <span className="text-fg-subtle tabular-nums">{formatMs(ms)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(4, Math.round((ms / maxMs) * 100))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
