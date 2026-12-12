import { ArrowRight, Cloud, Link2, MonitorSmartphone } from 'lucide-react';
import { Link } from '../components/Link';
import { DiffPreview, ForkFlowPreview, PlanPreview, WorkbenchPreview } from '../components/public/Previews';
import { Checklist, Section } from '../components/public/Section';
import { PRESETS } from '../core/presets';
import { howItWorksPath, playgroundPath, securityPath } from '../core/route';
import { preloadEngine } from '../core/runner/preload';
import { buttonClasses } from '../ui';

const LEAVES = [
  { icon: MonitorSmartphone, title: 'Run', body: 'Nothing. The query runs in Postgres inside this tab.' },
  { icon: Cloud, title: 'Save', body: 'The SQL text and the title, so the link works for others.' },
  { icon: Link2, title: 'Local-only link', body: 'Nothing. The SQL rides in the part of the address browsers never send.' },
];

export function LandingPage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="hero-ground pointer-events-none absolute inset-0" />
        <div className="relative mx-auto max-w-6xl px-5 pt-16 pb-20 lg:px-8 lg:pt-24">
          <div className="reveal mx-auto max-w-3xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-fg-muted">
              <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
              Postgres compiled to WebAssembly, running in your tab
            </p>
            <h1 className="mt-6 text-4xl font-semibold tracking-tight text-balance text-fg sm:text-6xl">
              Real Postgres in your browser. <span className="text-brand-fg">Share it like a repo.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">
              RepoDB runs Postgres inside your browser tab. Write a schema, seed it, query it, then share the SQL as a link that others can run, fork and
              send back.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to={playgroundPath()} onPointerEnter={preloadEngine} onFocus={preloadEngine} className={`${buttonClasses('primary')} h-10 px-5 text-sm`}>
                Open the playground
              </Link>
              <Link to={howItWorksPath} className={`${buttonClasses('secondary')} h-10 px-5 text-sm`}>
                How it works
              </Link>
            </div>
          </div>
          <div className="reveal mx-auto mt-14 max-w-5xl" style={{ ['--i' as string]: 2 }}>
            <WorkbenchPreview />
          </div>
        </div>
      </section>

      <Section eyebrow="01 · Run" title="Run SQL in a fresh database, every time" visual={<PlanPreview />}>
        <p>
          Each run starts an empty Postgres in a Web Worker, applies your schema and seed, then runs the query. Errors come back with the pane, the line
          and the SQLSTATE. A runaway query stops when you press Stop.
        </p>
        <Checklist
          items={[
            'EXPLAIN ANALYZE shows the real plan',
            'JSONB, window functions, CTEs and indexes behave as they do on a server',
            'Nothing is uploaded until you press Save',
          ]}
        />
      </Section>

      <Section eyebrow="02 · Share" title="Share a link, fork it, send it back" visual={<ForkFlowPreview />} flip tinted>
        <p>
          Save gives you a link anyone can open and run. Each save is a revision with its own permanent address. Anyone with the link can fork it into a
          copy of their own, change it, and propose the change back.
        </p>
      </Section>

      <Section eyebrow="03 · Review" title="Review a proposal like a pull request" visual={<DiffPreview />}>
        <p>
          The owner sees the files changed against the current version. Accept adds the proposal as a new revision. Decline closes it. If the original
          moved on after the fork, the page says so before you accept.
        </p>
      </Section>

      <section className="border-t border-border bg-surface/60">
        <div className="mx-auto max-w-6xl px-5 py-20 lg:px-8 lg:py-28">
          <div className="max-w-2xl space-y-4">
            <p className="font-code text-xs text-brand-fg">04 · Privacy</p>
            <h2 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">What leaves your tab</h2>
            <p className="text-[15px] leading-relaxed text-fg-muted">
              Running a query sends nothing to a server. Saving uploads the SQL text and title, and nothing else.
            </p>
          </div>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {LEAVES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-xl border border-border bg-surface p-5">
                <Icon size={18} aria-hidden="true" className="text-brand" />
                <p className="mt-4 text-sm font-semibold text-fg">{title}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">{body}</p>
              </li>
            ))}
          </ul>
          <Link to={securityPath} className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-brand-fg hover:underline">
            Read the security page <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-20 lg:px-8 lg:py-28">
          <h2 className="text-3xl font-semibold tracking-tight text-fg sm:text-4xl">Start from an example</h2>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {PRESETS.map((preset) => (
              <li key={preset.id}>
                <Link
                  to={playgroundPath(preset.id)}
                  onPointerEnter={preloadEngine}
                  onFocus={preloadEngine}
                  className="group flex h-full flex-col rounded-xl border border-border bg-surface p-5 transition-[transform,border-color] hover:-translate-y-0.5 hover:border-brand/50"
                >
                  <span className="text-sm font-semibold text-fg">{preset.title}</span>
                  <span className="mt-2 flex-1 text-[13px] leading-relaxed text-fg-muted">{preset.blurb}</span>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-brand-fg">
                    Open in the playground <ArrowRight size={14} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-border">
        <div className="mx-auto max-w-6xl px-5 py-24 text-center lg:px-8">
          <h2 className="text-3xl font-semibold tracking-tight text-balance text-fg sm:text-5xl">Paste a bug report as a working database</h2>
          <p className="mx-auto mt-4 max-w-xl text-[15px] text-fg-muted">
            Open the playground, paste the schema and the rows, and send a link instead of a wall of text.
          </p>
          <Link to={playgroundPath()} onPointerEnter={preloadEngine} onFocus={preloadEngine} className={`${buttonClasses('primary')} mt-8 h-10 px-5 text-sm`}>
            Start a blueprint
          </Link>
        </div>
      </section>
    </>
  );
}
