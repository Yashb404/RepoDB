import type { EngineStatus } from '../core/runner/engine';

// Where the SQL runs: the in-tab Postgres and its state. The label is read by tests and screen readers.
export function EngineBadge({ status }: { status: EngineStatus }) {
  return (
    <div
      aria-label="Where your SQL runs"
      className="inline-flex h-7 items-center rounded-full border border-border bg-surface px-3 text-xs whitespace-nowrap"
    >
      <EngineState status={status} />
    </div>
  );
}

function EngineState({ status }: { status: EngineStatus }) {
  if (status.state === 'failed') {
    return (
      <span className="text-danger" title={status.message}>
        ● failed to start
      </span>
    );
  }
  if (status.state === 'booting') {
    return (
      <span className="text-fg-muted">
        <span className="pulse-dot text-brand">●</span> starting Postgres…
      </span>
    );
  }
  return (
    <span className="text-fg">
      <span className="text-ok">●</span> Postgres {status.version}
    </span>
  );
}
