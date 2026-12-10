import { useState } from 'react';
import { Header } from './components/Header';
import { PresetStrip } from './components/PresetStrip';
import { ResultsPanel } from './components/ResultsPanel';
import { RunBar } from './components/RunBar';
import { Sheet } from './components/Sheet';
import { SqlEditor } from './components/SqlEditor';
import { PRESETS, type Preset } from './presets';
import type { RunInput } from './runner/types';
import { useEngine } from './runner/useEngine';

const RUN_KEY = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ ↵' : 'Ctrl ↵';

const toInput = ({ schemaSql, seedSql, querySql }: Preset): RunInput => ({ schemaSql, seedSql, querySql });

export function App() {
  const [input, setInput] = useState<RunInput>(() => toInput(PRESETS[0] as Preset));
  const [presetId, setPresetId] = useState<string | null>(PRESETS[0]?.id ?? null);
  const { status, run, start, cancel } = useEngine();

  const edit = (field: keyof RunInput) => (value: string) => setInput((prev) => ({ ...prev, [field]: value }));
  const runNow = () => void start(input);
  const pickPreset = (preset: Preset) => {
    setInput(toInput(preset));
    setPresetId(preset.id);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col gap-7 px-5 py-8 lg:px-8">
      <Header status={status} />
      <PresetStrip presets={PRESETS} activeId={presetId} onPick={pickPreset} />

      <main className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="grid min-w-0 content-start gap-5">
          <Sheet number="01" title="Schema" aside="tables, indexes, types" reveal={2}>
            <div className="h-60">
              <SqlEditor label="Schema SQL" value={input.schemaSql} onChange={edit('schemaSql')} onRun={runNow} />
            </div>
          </Sheet>
          <Sheet number="02" title="Seed" aside="rows to start with" reveal={3}>
            <div className="h-60">
              <SqlEditor label="Seed SQL" value={input.seedSql} onChange={edit('seedSql')} onRun={runNow} />
            </div>
          </Sheet>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Sheet
            number="03"
            title="Query"
            aside="what you want to know"
            reveal={4}
            footer={
              <RunBar run={run} runKey={RUN_KEY} disabled={status.state === 'failed'} onRun={runNow} onStop={cancel} />
            }
          >
            <div className="h-56">
              <SqlEditor label="Query SQL" value={input.querySql} onChange={edit('querySql')} onRun={runNow} />
            </div>
          </Sheet>
          <Sheet number="04" title="Result" reveal={5} className="flex-1">
            <div className="max-h-[70vh] min-h-64 overflow-auto">
              <ResultsPanel run={run} runKey={RUN_KEY} />
            </div>
          </Sheet>
        </div>
      </main>

      <footer className="flex flex-wrap justify-between gap-2 text-[10.5px] text-chalk-faint">
        <span>Postgres compiled to WebAssembly (PGlite). Every run starts from an empty database.</span>
        <a className="underline decoration-dotted underline-offset-4 hover:text-chalk-dim" href="https://github.com/Yashb404/RepoDB">
          source
        </a>
      </footer>
    </div>
  );
}
