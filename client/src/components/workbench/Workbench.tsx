import { FileCode2, Maximize2, Minimize2 } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { usePersistentNumber } from '../../core/hooks';
import type { RunInput } from '../../core/runner/types';
import type { EngineApi } from '../../core/runner/useEngine';
import { ResizeHandle } from '../../ui';
import { SqlEditor } from '../SqlEditor';
import { Results, summarize } from './Results';
import { RunButton, RunStatus } from './RunControls';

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
};

/**
 * The SQL workspace: three files in one large editor, Run, and a results panel that can be dragged taller.
 * All three editors stay mounted (each keeps its own undo history); only the selected one is shown.
 */
export function Workbench({ input, onEdit, engine, baseline, paneExtra }: Props) {
  const { status, run, start, cancel } = engine;
  const [active, setActive] = useState<Field>('querySql');
  const [resultsHeight, setResultsHeight] = usePersistentNumber('repodb:results-height:v1', 300, RESULTS_MIN, RESULTS_MAX);
  const [maximized, setMaximized] = useState(false);
  const column = useRef<HTMLDivElement>(null);

  const runNow = () => void start(input);
  const activeFile = FILES.find((f) => f.field === active)!;
  const edited = (field: Field) => baseline != null && baseline[field] !== input[field];
  const lineCount = (field: Field) => (input[field] ? input[field].split('\n').length : 0);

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
            const selected = file.field === active;
            return (
              <button
                key={file.field}
                type="button"
                role="tab"
                id={`file-tab-${file.field}`}
                aria-selected={selected}
                aria-controls={`file-panel-${file.field}`}
                onClick={() => setActive(file.field)}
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
        </div>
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
          <div className="ml-auto">
            <RunButton run={run} disabled={status.state === 'failed'} onRun={runNow} onStop={cancel} />
          </div>
        </div>

        <div className={`relative h-[45dvh] shrink-0 lg:h-auto lg:min-h-[140px] lg:flex-1 ${maximized ? 'lg:hidden' : ''}`}>
          {FILES.map((file) => (
            <div
              key={file.field}
              id={`file-panel-${file.field}`}
              role="tabpanel"
              aria-labelledby={`file-tab-${file.field}`}
              className={`absolute inset-0 ${file.field === active ? '' : 'invisible'}`}
            >
              <SqlEditor label={file.label} value={input[file.field]} onChange={(v) => onEdit(file.field, v)} onRun={runNow} />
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
    </div>
  );
}
