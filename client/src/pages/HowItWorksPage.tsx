import { Cpu, Database, Server } from 'lucide-react';
import { Link } from '../components/Link';
import { DiffPreview, ForkFlowPreview, WorkbenchPreview } from '../components/public/Previews';
import { playgroundPath } from '../core/route';
import { preloadEngine } from '../core/runner/preload';
import { buttonClasses } from '../ui';

const STEPS = [
  {
    title: 'Write and run',
    body: 'Three files make a blueprint: schema.sql, seed.sql and query.sql. Run executes all three in a new Postgres and shows every result set.',
  },
  {
    title: 'Save a link',
    body: 'Pick how long the link lives: 1 hour, 24 hours, 7 days or 30 days. Signed-in links can last 90 days. You get the link and an owner key, shown once.',
  },
  {
    title: 'Save revisions',
    body: 'Every save after the first is a new revision. Old revisions never change, so a link with ?rev=2 shows the same SQL forever.',
  },
  { title: 'Fork', body: 'Anyone with the link can fork a revision into their own copy, with unsaved edits included.' },
  { title: 'Propose', body: 'The owner of a fork can propose it back to the original. The proposal keeps a frozen copy of the SQL.' },
  {
    title: 'Accept or decline',
    body: "The original's owner reviews the diff against the current version and accepts or declines. Accepting saves a new revision.",
  },
];

const PARTS = [
  { icon: Cpu, title: 'In your tab', body: 'Postgres compiled to WebAssembly (PGlite) runs in a Web Worker. Each run gets a new instance, and Stop ends the worker.' },
  { icon: Server, title: 'On the server', body: 'Express validates every request and stores text. It never runs SQL.' },
  { icon: Database, title: 'In MongoDB', body: 'SQL text, revisions, expiry and ownership. An index removes blueprints when they expire.' },
];

export function HowItWorksPage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="hero-ground pointer-events-none absolute inset-0" />
        <div className="reveal relative mx-auto max-w-6xl px-5 pt-16 pb-16 lg:px-8 lg:pt-24">
          <p className="font-code text-xs text-brand-fg">How it works</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-balance text-fg sm:text-5xl">How RepoDB works</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">From a blank query to an accepted change, in six steps.</p>
        </div>
      </section>

      <section className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:px-8">
          <ol className="space-y-0">
            {STEPS.map((step, i) => (
              <li key={step.title} className="relative flex gap-5 pb-10 last:pb-0">
                {i < STEPS.length - 1 && <span aria-hidden="true" className="absolute top-9 bottom-0 left-[17px] w-px bg-border" />}
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border-strong bg-surface font-code text-[13px] text-brand-fg">
                  {i + 1}
                </span>
                <div className="space-y-1.5 pt-1.5">
                  <h2 className="text-lg font-semibold text-fg">{step.title}</h2>
                  <p className="text-[15px] leading-relaxed text-fg-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <WorkbenchPreview />
            <ForkFlowPreview />
            <DiffPreview />
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-surface/60">
        <div className="mx-auto max-w-6xl px-5 py-20 lg:px-8">
          <h2 className="text-3xl font-semibold tracking-tight text-fg">Under the hood</h2>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {PARTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="rounded-xl border border-border bg-surface p-5">
                <Icon size={18} aria-hidden="true" className="text-brand" />
                <p className="mt-4 text-sm font-semibold text-fg">{title}</p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">{body}</p>
              </li>
            ))}
          </ul>
          <Link to={playgroundPath()} onPointerEnter={preloadEngine} onFocus={preloadEngine} className={`${buttonClasses('primary')} mt-10 h-10 px-5 text-sm`}>
            Try it in the playground
          </Link>
        </div>
      </section>
    </>
  );
}
