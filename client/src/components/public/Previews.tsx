import { FileCode2, GitFork, GitMerge, History } from 'lucide-react';
import type { ReactNode } from 'react';

// Static HTML replicas of the real product UI for the public pages. They never load Postgres,
// so "/" stays light; the data in them is what the bundled examples actually return.

/** Browser-window chrome around a product fragment. */
export function AppFrame({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-border-strong bg-surface shadow-card ${className}`}>
      <div className="flex h-9 items-center gap-2 border-b border-border bg-surface-2 px-3">
        <span aria-hidden="true" className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
        </span>
        <span className="mx-auto truncate rounded-md bg-surface px-3 py-0.5 font-code text-[11px] text-fg-subtle">{title}</span>
        <span className="w-10" aria-hidden="true" />
      </div>
      {children}
    </div>
  );
}

const k = (t: string) => <span className="text-[var(--code-keyword)]">{t}</span>;
const s = (t: string) => <span className="text-[var(--code-string)]">{t}</span>;
const c = (t: string) => <span className="text-[var(--code-comment)] italic">{t}</span>;

const QUERY_LINES: ReactNode[] = [
  c('-- Waterproof shoes that come in size 9'),
  <>
    {k('SELECT')} name, attrs-&gt;&gt;{s("'color'")} {k('AS')} color
  </>,
  <>{k('FROM')} products</>,
  <>
    {k('WHERE')} attrs @&gt; {s(`'{"waterproof": true}'`)}
  </>,
  <>
    {'  '}
    {k('AND')} attrs-&gt;{s("'sizes'")} @&gt; {s("'9'")}
  </>,
  <>
    {k('ORDER BY')} name;
  </>,
];

/** The workbench: files on the left, the editor, the results table. */
export function WorkbenchPreview() {
  return (
    <AppFrame title="repodb · /new">
      <div className="grid text-left sm:grid-cols-[11rem_1fr]">
        <div className="hidden border-r border-border bg-sidebar p-2 sm:block">
          <p className="px-2 pt-1 pb-1.5 text-[10.5px] font-medium text-fg-subtle">Files</p>
          {[
            ['schema.sql', 8],
            ['seed.sql', 7],
            ['query.sql', 6],
          ].map(([name, lines]) => (
            <div
              key={name}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[12px] ${name === 'query.sql' ? 'bg-surface-2 text-fg' : 'text-fg-muted'}`}
            >
              <FileCode2 size={13} aria-hidden="true" className={name === 'query.sql' ? 'text-brand' : ''} />
              <span className="font-code">{name}</span>
              <span className="ml-auto text-[10.5px] text-fg-subtle">{lines}</span>
            </div>
          ))}
        </div>
        <div className="min-w-0">
          <div className="flex h-10 items-center justify-between border-b border-border px-3">
            <span className="font-code text-[12px] text-fg">query.sql</span>
            <span className="inline-flex h-7 items-center gap-1.5 rounded-md bg-brand px-2.5 text-[12px] font-semibold text-on-brand">▶ Run</span>
          </div>
          <pre className="overflow-hidden px-3 py-3 font-code text-[12px] leading-[1.7] text-fg">
            {QUERY_LINES.map((line, i) => (
              <div key={i} className="flex gap-3">
                <span className="w-4 shrink-0 text-right text-fg-subtle select-none">{i + 1}</span>
                <span className="truncate">{line}</span>
              </div>
            ))}
          </pre>
          <div className="border-t border-border">
            <div className="flex h-9 items-center gap-3 px-3 text-[11.5px]">
              <span className="font-medium text-fg">Results</span>
              <span className="whitespace-nowrap text-fg-subtle">1 statement · 2 rows</span>
              <span className="ml-auto hidden truncate text-fg-subtle xl:inline">schema 7.3 ms · seed 1.2 ms · query 1.7 ms</span>
            </div>
            <table className="w-full border-t border-border font-code text-[12px]">
              <thead>
                <tr className="bg-surface-2 text-fg-muted">
                  <th className="w-8 px-2 py-1.5 text-right font-normal text-fg-subtle">#</th>
                  <th className="border-l border-border px-3 py-1.5 text-left font-medium">name</th>
                  <th className="border-l border-border px-3 py-1.5 text-left font-medium">color</th>
                </tr>
              </thead>
              <tbody className="text-fg">
                {[
                  ['Hiking boot', 'brown'],
                  ['Trail runner', 'red'],
                ].map(([name, color], i) => (
                  <tr key={name} className="border-t border-border/70">
                    <td className="px-2 py-1.5 text-right text-fg-subtle">{i + 1}</td>
                    <td className="border-l border-border/70 px-3 py-1.5">{name}</td>
                    <td className="border-l border-border/70 px-3 py-1.5">{color}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppFrame>
  );
}

/** Two EXPLAIN ANALYZE plans: before and after the index (shapes from the "Index vs sequential scan" example). */
export function PlanPreview() {
  return (
    <AppFrame title="Results · 2 plans">
      <div className="space-y-3 p-4 font-code text-[11.5px] leading-relaxed">
        <div>
          <p className="mb-1 font-sans text-[11px] font-medium text-fg-muted">Statement 1 · before the index</p>
          <pre className="overflow-hidden rounded-md border border-border bg-surface-2 p-3 text-fg">
            {'Seq Scan on events  (rows=10)\n  Filter: (user_id = 42)\n  Rows Removed by Filter: 49990\nExecution Time: 5.725 ms'}
          </pre>
        </div>
        <div>
          <p className="mb-1 font-sans text-[11px] font-medium text-fg-muted">Statement 2 · after CREATE INDEX</p>
          <pre className="overflow-hidden rounded-md border border-brand/40 bg-brand/5 p-3 text-fg">
            {'Bitmap Heap Scan on events  (rows=10)\n  ->  Bitmap Index Scan on events_user_id_idx\n        Index Cond: (user_id = 42)\nExecution Time: 0.083 ms'}
          </pre>
        </div>
      </div>
    </AppFrame>
  );
}

/** A proposal's "files changed" with the accept box, as the owner sees it. */
export function DiffPreview() {
  return (
    <AppFrame title="Proposal #1 · Include blue products">
      <div className="space-y-3 p-4">
        <div className="overflow-hidden rounded-lg border border-border">
          <div className="flex items-center gap-2 border-b border-border bg-surface-2 px-3 py-1.5">
            <FileCode2 size={13} aria-hidden="true" className="text-fg-muted" />
            <span className="font-code text-[11.5px] text-fg">query.sql</span>
            <span className="ml-auto font-code text-[11px] text-ok">+1</span>
            <span className="font-code text-[11px] text-danger">−1</span>
          </div>
          <div className="font-code text-[11.5px] leading-5">
            <div className="bg-danger/10 px-3 text-fg">
              <span className="mr-2 text-danger">−</span>SELECT name FROM products WHERE attrs-&gt;&gt;'color' = 'red';
            </div>
            <div className="bg-ok/10 px-3 text-fg">
              <span className="mr-2 text-ok">+</span>SELECT name FROM products WHERE attrs-&gt;&gt;'color' IN ('red', 'blue');
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/40 bg-brand/5 px-3 py-2.5">
          <span className="flex items-center gap-2 text-[12.5px] font-medium text-fg">
            <GitMerge size={15} aria-hidden="true" className="text-brand" />
            Accept this proposal
          </span>
          <span className="flex gap-2">
            <span className="inline-flex h-7 items-center rounded-md border border-border-strong bg-surface-2 px-2.5 text-[12px] text-fg">Decline</span>
            <span className="inline-flex h-7 items-center rounded-md bg-brand px-2.5 text-[12px] font-semibold text-on-brand">Accept</span>
          </span>
        </div>
      </div>
    </AppFrame>
  );
}

/** Blueprint → fork → proposal, as three linked cards. */
export function ForkFlowPreview() {
  const card = (icon: ReactNode, title: string, meta: string, tone = '') => (
    <div className={`rounded-lg border bg-surface p-3.5 ${tone || 'border-border'}`}>
      <p className="flex items-center gap-2 text-[13px] font-medium text-fg">
        {icon}
        {title}
      </p>
      <p className="mt-1 font-code text-[11px] text-fg-subtle">{meta}</p>
    </div>
  );
  const line = <span aria-hidden="true" className="mx-auto block h-6 w-px bg-border-strong sm:mx-0 sm:h-px sm:w-full" />;
  return (
    <div className="grid items-center gap-0 sm:grid-cols-[1fr_2rem_1fr_2rem_1fr]">
      {card(<History size={15} className="text-fg-muted" aria-hidden="true" />, 'Orders demo', '/b/4X2w… · rev 2')}
      {line}
      {card(<GitFork size={15} className="text-fg-muted" aria-hidden="true" />, 'Your fork', 'forked from 4X2w…@2')}
      {line}
      {card(<GitMerge size={15} className="text-brand" aria-hidden="true" />, 'Proposal #1', 'open · 1 file changed', 'border-brand/50')}
    </div>
  );
}

