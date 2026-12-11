import type { ReactNode } from 'react';
import type { EngineStatus } from '../runner/engine';
import { stagger } from '../stagger';
import { Link } from './Link';

// Masthead plus an engineering-drawing title block that states the privacy model.
export function Header({ status, uploaded }: { status: EngineStatus; uploaded: string }) {
  return (
    <header className="reveal flex flex-wrap items-end justify-between gap-6" style={stagger(0)}>
      <div>
        <h1 className="font-display text-5xl leading-none tracking-tight text-chalk italic">
          <Link to="/">
            Repo<span className="text-signal not-italic">DB</span>
          </Link>
        </h1>
        <p className="mt-2 max-w-md text-[12px] leading-relaxed text-chalk-dim">
          Real Postgres, drafted in your browser tab. Write a schema, seed it, query it.
        </p>
      </div>

      <dl className="grid grid-cols-[auto_auto] border border-rule text-[11px]" aria-label="Where your SQL runs">
        <TitleRow term="Engine">
          <EngineBadge status={status} />
        </TitleRow>
        <TitleRow term="Runs in">this tab, fresh each run</TitleRow>
        <TitleRow term="Uploaded" last>
          {uploaded}
        </TitleRow>
      </dl>
    </header>
  );
}

function TitleRow({ term, last = false, children }: { term: string; last?: boolean; children: ReactNode }) {
  const rule = last ? '' : 'border-b border-rule';
  return (
    <>
      <dt className={`label border-r border-rule px-3 py-1.5 ${rule}`}>{term}</dt>
      <dd className={`px-3 py-1.5 text-chalk ${rule}`}>{children}</dd>
    </>
  );
}

function EngineBadge({ status }: { status: EngineStatus }) {
  if (status.state === 'failed') {
    return <span className="text-fault" title={status.message}>● failed to start</span>;
  }
  if (status.state === 'booting') {
    return (
      <span className="text-chalk-dim">
        <span className="pulse-dot text-signal-soft">●</span> starting Postgres…
      </span>
    );
  }
  return (
    <span>
      <span className="text-ok">●</span> Postgres {status.version}
    </span>
  );
}
