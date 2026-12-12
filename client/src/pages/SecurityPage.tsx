import { Ban, Clock, Database, KeyRound, ScanSearch, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { GitHubMark } from '../ui';

const TOPICS: { icon: typeof Ban; title: string; body: ReactNode }[] = [
  {
    icon: Database,
    title: 'What the server stores',
    body: (
      <>
        SQL text, titles, revision messages and expiry dates. A SHA-256 hash of each owner key, never the key. If you sign in: your GitHub id, login,
        display name, avatar link and when you last signed in.
      </>
    ),
  },
  {
    icon: Ban,
    title: 'What it never does',
    body: <>Run your SQL. Keep your GitHub access token. List or search blueprints: a link is the only way in.</>,
  },
  {
    icon: KeyRound,
    title: 'Owner keys',
    body: (
      <>
        A new blueprint comes with a random owner key, shown once. Whoever holds it can save revisions and delete. Lost keys cannot be recovered; signing
        in with GitHub removes the need for one.
      </>
    ),
  },
  {
    icon: ScanSearch,
    title: 'Secret scanner',
    body: (
      <>
        Before upload, the browser checks the SQL for AWS access keys, private keys and passwords inside connection strings, and the server checks again.
        Those are refused. Tokens that look random are allowed, with a warning.
      </>
    ),
  },
  {
    icon: Clock,
    title: 'Links expire',
    body: (
      <>
        Every blueprint has an end date. A database index deletes expired blueprints, and every read checks the date too, so an expired link stops working
        at once.
      </>
    ),
  },
  {
    icon: ShieldCheck,
    title: 'The page cannot call out',
    body: (
      <>
        A strict Content Security Policy stops the page from running scripts from elsewhere or sending data anywhere but RepoDB itself. The one outside
        host it loads from is GitHub&apos;s avatar server.
      </>
    ),
  },
];

export function SecurityPage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="hero-ground pointer-events-none absolute inset-0" />
        <div className="reveal relative mx-auto max-w-6xl px-5 pt-16 pb-16 lg:px-8 lg:pt-24">
          <p className="font-code text-xs text-brand-fg">Security & privacy</p>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-balance text-fg sm:text-5xl">Security and privacy</h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">
            What the server keeps, what it refuses to do, and how links stay private.
          </p>
        </div>
      </section>

      <section className="border-t border-border">
        <ul className="mx-auto grid max-w-6xl gap-px overflow-hidden px-5 py-20 sm:grid-cols-2 lg:px-8">
          {TOPICS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="border-b border-border py-8 sm:odd:pr-10 sm:even:pl-10 sm:even:border-l">
              <Icon size={20} aria-hidden="true" className="text-brand" />
              <h2 className="mt-4 text-lg font-semibold text-fg">{title}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-fg-muted">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-border bg-surface/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-16 lg:px-8">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-fg">Read the code</h2>
            <p className="text-[15px] text-fg-muted">Every claim on this page has a test behind it in the repository.</p>
          </div>
          <a
            href="https://github.com/Yashb404/RepoDB"
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border-strong bg-surface-2 px-5 text-sm font-medium text-fg hover:bg-surface-3"
          >
            <GitHubMark size={16} />
            Source on GitHub
          </a>
        </div>
      </section>
    </>
  );
}
