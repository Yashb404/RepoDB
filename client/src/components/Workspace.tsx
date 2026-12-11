import type { RunInput } from '../core/runner/types';
import type { EngineApi } from '../core/runner/useEngine';
import { ResultsPanel } from './ResultsPanel';
import { RunBar } from './RunBar';
import { Sheet } from './Sheet';
import { SqlEditor } from './SqlEditor';

const RUN_KEY = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ ↵' : 'Ctrl ↵';

type Props = { input: RunInput; onEdit: (field: keyof RunInput, value: string) => void; engine: EngineApi };

// The four sheets (schema, seed, query, result) plus the run bar. Used by every page.
export function Workspace({ input, onEdit, engine }: Props) {
  const { status, run, start, cancel } = engine;
  const runNow = () => void start(input);
  const runBar = <RunBar run={run} runKey={RUN_KEY} disabled={status.state === 'failed'} onRun={runNow} onStop={cancel} />;

  return (
    <>
      <main className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="grid min-w-0 content-start gap-5">
          <Sheet number="01" title="Schema" aside="tables, indexes, types" reveal={2}>
            <div className="h-60">
              <SqlEditor label="Schema SQL" value={input.schemaSql} onChange={(v) => onEdit('schemaSql', v)} onRun={runNow} />
            </div>
          </Sheet>
          <Sheet number="02" title="Seed" aside="rows to start with" reveal={3}>
            <div className="h-60">
              <SqlEditor label="Seed SQL" value={input.seedSql} onChange={(v) => onEdit('seedSql', v)} onRun={runNow} />
            </div>
          </Sheet>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Sheet number="03" title="Query" aside="what you want to know" reveal={4} footer={<div className="hidden lg:block">{runBar}</div>}>
            <div className="h-56">
              <SqlEditor label="Query SQL" value={input.querySql} onChange={(v) => onEdit('querySql', v)} onRun={runNow} />
            </div>
          </Sheet>
          <Sheet number="04" title="Result" reveal={5} className="flex-1">
            <div className="max-h-[70vh] min-h-64 overflow-auto">
              <ResultsPanel run={run} runKey={RUN_KEY} />
            </div>
          </Sheet>
        </div>
      </main>

      {/* Phones: Run stays pinned to the bottom of the screen. The inline copy above is hidden there. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-ink-950/95 backdrop-blur lg:hidden">{runBar}</div>
    </>
  );
}
