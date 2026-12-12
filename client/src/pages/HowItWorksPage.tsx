import { ArrowRight, Check, Clock3, FileCode2, GitPullRequest, Play, Table2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from '../components/Link';
import { AppFrame, DiffPreview, ForkFlowPreview, PlanPreview, WorkbenchPreview } from '../components/public/Previews';
import { dashboardPath, myProposalsPath, playgroundPath, securityPath } from '../core/route';
import { buttonClasses } from '../ui';

const STEPS = [
  {
    id: 'pick-a-start',
    title: 'Pick a start',
    body: 'Start with an empty database or choose an example. The examples cover JSONB filtering, window-function ranking, and query plans.',
    to: playgroundPath(),
    visual: 'start',
  },
  {
    id: 'write-the-three-files',
    title: 'Write the three files',
    body: 'schema.sql defines tables, seed.sql inserts rows, and query.sql asks a question. RepoDB runs them in that order.',
    to: playgroundPath('jsonb-filter'),
    visual: 'workbench',
  },
  {
    id: 'run',
    title: 'Run',
    body: 'Press Run or Ctrl+Enter. Each run starts a fresh Postgres instance in your browser tab. Results include timings; errors include the file, line, and SQLSTATE. Stop terminates the worker.',
    to: playgroundPath('window-ranking'),
    visual: 'run',
  },
  {
    id: 'look-inside',
    title: 'Look inside',
    body: 'Inspect tables after a run, read EXPLAIN ANALYZE output, and export result sets as CSV or Markdown.',
    to: playgroundPath('index-vs-seq'),
    visual: 'plans',
  },
  {
    id: 'save-and-share',
    title: 'Save & share',
    body: 'Saving sends the title and SQL files to RepoDB. Choose an expiry; the owner key is shown once. A Guest session keeps its owner keys in this browser, while GitHub sign-in links blueprints to your account.',
    to: dashboardPath,
    visual: 'share',
  },
  {
    id: 'fork',
    title: 'Fork',
    body: 'Open a blueprint link and choose Fork to make your own copy. The playground is already a private scratch copy, so it has nothing to fork.',
    to: playgroundPath(),
    visual: 'fork',
  },
  {
    id: 'revisions-and-compare',
    title: 'Revisions and compare',
    body: 'Each save after the first creates a new revision. A ?rev=N link keeps pointing to that snapshot; compare two revisions to see their SQL changes.',
    to: dashboardPath,
    visual: 'revisions',
  },
  {
    id: 'propose-and-review',
    title: 'Propose and review',
    body: 'From a fork, propose changes to its parent. The parent owner can review the diff and accept or decline; if the parent changed since the fork, the proposal shows that it moved on.',
    to: myProposalsPath,
    visual: 'proposal',
  },
] as const;

const FAQ = [
  {
    question: 'Is my SQL uploaded when I run it?',
    answer: 'No. SQL runs in a Postgres worker in your browser. Saving a blueprint uploads its title and SQL files.',
  },
  {
    question: 'What happens when a link expires?',
    answer: 'The blueprint is no longer readable. Expired and unknown links return the same not-found response.',
  },
  {
    question: 'I lost my owner key.',
    answer: 'RepoDB cannot recover it. If the blueprint is linked to your GitHub account, use that account; otherwise the key is required for owner actions.',
  },
  {
    question: 'Why is the first load slow?',
    answer: 'The browser downloads and starts the Postgres WebAssembly engine on the first playground visit. Later visits can use the browser cache.',
  },
  {
    question: 'Which Postgres features work?',
    answer: 'RepoDB runs Postgres 17 through PGlite. The examples cover JSONB, GIN indexes, window functions, CTEs, and EXPLAIN ANALYZE.',
  },
];

export function HowItWorksPage() {
  const [activeStep, setActiveStep] = useState<string>(STEPS[0].id);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const id = visible[0]?.target.id;
        if (id) setActiveStep(id);
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0 },
    );
    for (const step of STEPS) {
      const element = document.getElementById(step.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <header className="relative overflow-hidden border-b border-border">
        <div aria-hidden="true" className="hero-ground pointer-events-none absolute inset-0" />
        <div className="relative mx-auto max-w-6xl px-5 py-16 lg:px-8 lg:py-20">
          <p className="font-code text-xs text-brand-fg">How it works</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-balance text-fg sm:text-5xl">
            Your first blueprint in 2 minutes
          </h1>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-12 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-14 lg:px-8 lg:py-16">
        <nav aria-label="Tutorial steps" className="hidden lg:block">
          <ol className="sticky top-8 space-y-1">
            {STEPS.map((step, index) => (
              <li key={step.id}>
                <a
                  href={`#${step.id}`}
                  aria-current={activeStep === step.id ? 'step' : undefined}
                  className={`flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] ${
                    activeStep === step.id ? 'bg-surface-2 font-medium text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                  }`}
                >
                  <span className="font-code text-[11px] text-fg-subtle">{String(index + 1).padStart(2, '0')}</span>
                  <span className="truncate">{step.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0">
          <div className="space-y-14">
            {STEPS.map((step, index) => (
              <section key={step.id} id={step.id} aria-labelledby={`${step.id}-title`} className="scroll-mt-8">
                <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(260px,0.9fr)] md:items-start md:gap-8">
                  <div>
                    <p className="font-code text-xs text-brand-fg">Step {index + 1}</p>
                    <h2 id={`${step.id}-title`} className="mt-2 text-xl font-semibold tracking-tight text-fg">
                      {step.title}
                    </h2>
                    <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-fg-muted">{step.body}</p>
                    <Link
                      to={step.to}
                      className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 text-xs font-medium text-fg hover:bg-surface-2"
                    >
                      Try it <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                  <StepVisual kind={step.visual} />
                </div>
              </section>
            ))}
          </div>

          <section aria-labelledby="under-the-hood" className="mt-16 border-t border-border pt-10">
            <h2 id="under-the-hood" className="text-2xl font-semibold tracking-tight text-fg">
              Under the hood
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <article className="rounded-lg border border-border bg-surface p-4">
                <h3 className="text-sm font-semibold text-fg">In your tab</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">
                  PGlite runs Postgres in a Web Worker. Each run gets a fresh instance; Stop terminates that worker.
                </p>
              </article>
              <article className="rounded-lg border border-border bg-surface p-4">
                <h3 className="text-sm font-semibold text-fg">On the server</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">
                  Express validates requests and MongoDB stores blueprint text, revisions, expiry, and ownership. The server never executes SQL.
                </p>
              </article>
            </div>
          </section>

          <section aria-labelledby="faq" className="mt-16 border-t border-border pt-10">
            <h2 id="faq" className="text-2xl font-semibold tracking-tight text-fg">
              FAQ
            </h2>
            <dl className="mt-5 divide-y divide-border">
              {FAQ.map((item) => (
                <div key={item.question} className="py-4">
                  <dt className="text-sm font-medium text-fg">{item.question}</dt>
                  <dd className="mt-1.5 max-w-[70ch] text-[13px] leading-relaxed text-fg-muted">{item.answer}</dd>
                </div>
              ))}
            </dl>
            <Link to={securityPath} className="mt-5 inline-flex text-sm font-medium text-brand-fg hover:underline">
              Security & privacy
            </Link>
          </section>

          <Link to={playgroundPath()} className={`${buttonClasses('primary')} mt-12 h-10 px-5 text-sm`}>
            Open the playground
          </Link>
        </div>
      </div>
    </>
  );
}

function StepVisual({ kind }: { kind: (typeof STEPS)[number]['visual'] }) {
  if (kind === 'workbench') return <WorkbenchPreview />;
  if (kind === 'plans') return <PlanPreview />;
  if (kind === 'fork') return <ForkFlowPreview />;
  if (kind === 'proposal') return <DiffPreview />;

  if (kind === 'start') {
    return (
      <AppFrame title="repodb · /new">
        <div className="grid gap-2 p-3 sm:grid-cols-2">
          {['Blank database', 'Start from an example', 'Import a .sql file', 'Open a share link'].map((choice) => (
            <div key={choice} className="flex items-center gap-2 rounded-md border border-border bg-surface-2/50 p-2.5 text-xs text-fg">
              <FileCode2 size={13} aria-hidden="true" className="text-brand" />
              {choice}
            </div>
          ))}
        </div>
      </AppFrame>
    );
  }

  if (kind === 'run') {
    return (
      <AppFrame title="query.sql · Results">
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded bg-brand px-2 py-1 font-medium text-on-brand">
              <Play size={11} aria-hidden="true" /> Run
            </span>
            <span className="font-code text-fg-muted">Ctrl+Enter</span>
            <span className="ml-auto inline-flex items-center gap-1 text-fg-subtle"><Clock3 size={12} /> 10 ms</span>
          </div>
          <div className="rounded-md border border-border p-3 font-code text-xs text-fg-muted">
            <p>schema&nbsp;&nbsp;4.8 ms</p>
            <p>seed&nbsp;&nbsp;&nbsp;&nbsp;2.1 ms</p>
            <p>query&nbsp;&nbsp;3.1 ms</p>
          </div>
          <p className="text-[11px] text-fg-subtle">File · line · SQLSTATE</p>
        </div>
      </AppFrame>
    );
  }

  if (kind === 'share') {
    return (
      <AppFrame title="Save & share">
        <div className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-xs text-fg"><Check size={14} className="text-ok" /> Title and SQL files</div>
          <div className="flex items-center gap-2 text-xs text-fg"><Clock3 size={14} className="text-fg-subtle" /> Expiry</div>
          <div className="rounded-md border border-border bg-surface-2 p-3 text-xs">
            <p className="font-medium text-fg">Owner key · shown once</p>
            <p className="mt-1 font-code text-fg-subtle">••••••••••••••••</p>
          </div>
        </div>
      </AppFrame>
    );
  }

  return (
    <AppFrame title={kind === 'revisions' ? 'History · Revisions' : 'Blueprint'}>
      {kind === 'revisions' ? (
        <ol className="space-y-2 p-4 text-xs">
          <li className="flex items-center gap-2 text-fg"><Clock3 size={13} className="text-brand" /> Revision 2 · current</li>
          <li className="flex items-center gap-2 text-fg-muted"><Clock3 size={13} /> Revision 1</li>
          <li className="mt-3 border-t border-border pt-3 font-code text-fg-subtle">?rev=1 · ?rev=2</li>
        </ol>
      ) : (
        <div className="flex items-center gap-2 p-4 text-xs text-fg">
          <Table2 size={14} className="text-brand" /> SQL · History · Compare
          <GitPullRequest size={14} className="ml-auto text-fg-subtle" />
        </div>
      )}
    </AppFrame>
  );
}
