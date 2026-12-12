import { Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RunState } from '../../core/runner/useEngine';
import type { Timings } from '../../core/runner/types';

export const RUN_KEY = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ ↵' : 'Ctrl ↵';

/** The one primary action. While a query runs it turns into Stop. */
export function RunButton({ run, disabled, onRun, onStop }: { run: RunState; disabled: boolean; onRun: () => void; onStop: () => void }) {
  if (run.state === 'running') {
    return (
      <button
        type="button"
        onClick={onStop}
        className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-danger/50 bg-danger/10 px-3 text-[13px] font-medium text-danger hover:bg-danger/20"
      >
        <Square size={11} fill="currentColor" aria-hidden="true" />
        Stop
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onRun}
      disabled={disabled}
      className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border border-brand/60 bg-brand px-3 text-[13px] font-semibold text-on-brand transition-colors hover:bg-brand-hover active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
    >
      ▶ Run
      <kbd className="rounded border border-on-brand/25 px-1 font-code text-[10.5px] font-normal [@media(pointer:coarse)]:hidden">{RUN_KEY}</kbd>
    </button>
  );
}

/** Idle hint, live elapsed time, or the phase timings of the last run. */
export function RunStatus({ run }: { run: RunState }) {
  if (run.state === 'running') return <Elapsed since={run.startedAt} />;
  if (run.state === 'idle') return <span>Fresh database every run</span>;
  const { result } = run;
  if ('cancelled' in result) return <span>Stopped</span>;
  return <TimingLine timings={result.timings} />;
}

export function TimingLine({ timings }: { timings: Timings }) {
  const parts = Object.entries(timings).map(([phase, ms]) => `${phase} ${formatMs(ms)}`);
  return parts.length ? <span>{parts.join(' · ')}</span> : null;
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, []);
  return <span className="text-brand-fg">Running {formatMs(now - since)}</span>;
}

export function formatMs(ms: number | undefined): string {
  if (ms === undefined) return '–';
  return ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`;
}
