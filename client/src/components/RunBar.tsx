import { useEffect, useState } from 'react';
import type { RunState } from '../core/runner/useEngine';
import { formatMs, TimingLine } from './ResultsPanel';

type Props = { run: RunState; runKey: string; disabled: boolean; onRun: () => void; onStop: () => void };

// The single primary action. While a query runs it turns into Stop.
export function RunBar({ run, runKey, disabled, onRun, onStop }: Props) {
  const running = run.state === 'running';
  return (
    <div className={`flex items-center justify-between gap-4 px-3 py-2.5 ${running ? 'marching' : ''}`}>
      {running ? (
        <button
          type="button"
          onClick={onStop}
          className="label border border-signal px-4 py-2 text-signal-soft transition-colors hover:bg-signal/15"
        >
          ■ Stop
        </button>
      ) : (
        <button
          type="button"
          onClick={onRun}
          disabled={disabled}
          className="label flex items-center gap-3 whitespace-nowrap bg-signal px-4 py-2 font-semibold text-ink-950 shadow-[0_0_24px_-6px] shadow-signal/70 transition hover:bg-signal-soft active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40"
        >
          ▶ Run <span className="kbd border-ink-950/40 [@media(pointer:coarse)]:hidden">{runKey}</span>
        </button>
      )}
      <p className="text-right text-[11px] text-chalk-faint" aria-live="polite">
        <RunStatus run={run} />
      </p>
    </div>
  );
}

function RunStatus({ run }: { run: RunState }) {
  if (run.state === 'running') return <Elapsed since={run.startedAt} />;
  if (run.state === 'idle') return <>fresh database every run</>;
  const { result } = run;
  if ('cancelled' in result) return <>stopped</>;
  return <TimingLine timings={result.timings} />;
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(timer);
  }, []);
  return <span className="text-signal-soft">running {formatMs(now - since)}</span>;
}
