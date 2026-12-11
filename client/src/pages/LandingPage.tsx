import { signInHref, useAuth } from '../core/auth';
import { Link } from '../components/Link';
import { PRESETS } from '../core/presets';
import { Badge, Button, Card } from '../ui';

const STEPS = [
  { n: '1', title: 'Write & run in your tab', body: 'Schema, seed, and query SQL execute in a real Postgres 19 WebAssembly engine inside a Web Worker.' },
  { n: '2', title: 'Save a link', body: 'Upload only your SQL text and title. Get a permanent link with an optional expiry (up to 90 days signed in).' },
  { n: '3', title: 'Fork, revise, compare history', body: 'Save immutable revisions with ?rev=N links, or fork any blueprint into your own editable copy.' },
];

const FEATURES = [
  { title: 'SQL runs locally', body: 'Every query runs in PGlite inside your browser tab. The server never executes SQL.' },
  { title: 'Immutable revisions', body: 'Every revision gets a permanent ?rev=N URL and a commit-style message.' },
  { title: 'Fork anything', body: 'Anyone with a link can fork a snapshot—even with unsaved local edits.' },
  { title: 'Secret scanner', body: 'Client and server both scan for AWS keys, private keys, and credentials before upload.' },
  { title: 'Expiring links', body: 'Links auto-expire after 1 hour, 24 hours, 7 days, 30 days, or 90 days (signed in).' },
  { title: 'Optional GitHub accounts', body: 'Anonymous use works end to end. Sign in to edit from any device without managing keys.' },
];

export function LandingPage() {
  const { enabled, user } = useAuth();

  return (
    <div className="space-y-12 pb-6">
      {/* Hero */}
      <section className="space-y-5 pt-4">
        <Badge tone="accent">Postgres 19 · WebAssembly · In-browser</Badge>
        <h1 className="max-w-3xl font-display text-4xl leading-tight font-normal tracking-tight text-chalk sm:text-5xl">
          Real Postgres in your browser. Share it like a repo.
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-chalk-dim">
          Draft schemas, seed data, and queries in an isolated Postgres tab. Save a link, version revisions, and fork repros without spinning up a server.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            to="/new"
            className="inline-flex items-center justify-center rounded-sm bg-signal px-4 py-2 text-xs font-semibold text-ink-950 transition-colors hover:bg-signal-soft"
          >
            Open the playground
          </Link>
          {enabled && user && (
            <Link
              to="/me"
              className="inline-flex items-center justify-center rounded-sm border border-rule bg-ink-850 px-4 py-2 text-xs text-chalk transition-colors hover:border-chalk-dim"
            >
              Your dashboard
            </Link>
          )}
          {enabled && !user && (
            <a
              href={signInHref('/me')}
              className="inline-flex items-center justify-center rounded-sm border border-rule bg-ink-850 px-4 py-2 text-xs text-chalk transition-colors hover:border-chalk-dim"
            >
              Sign in with GitHub
            </a>
          )}
        </div>
      </section>

      {/* How it works */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold tracking-wider text-chalk-dim uppercase">How it works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s) => (
            <Card key={s.n} className="space-y-2">
              <span className="text-[11px] font-semibold text-signal-soft">Step {s.n}</span>
              <h3 className="text-sm font-medium text-chalk">{s.title}</h3>
              <p className="text-xs leading-relaxed text-chalk-dim">{s.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Feature grid */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold tracking-wider text-chalk-dim uppercase">Built for reproducible SQL</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Card key={f.title} className="space-y-1.5">
              <h3 className="text-xs font-semibold text-chalk">{f.title}</h3>
              <p className="text-xs leading-relaxed text-chalk-dim">{f.body}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Privacy strip */}
      <Card className="flex flex-wrap items-center justify-between gap-4 border-rule/80 bg-ink-900/60">
        <div className="space-y-1">
          <h2 className="text-xs font-semibold text-chalk">Privacy by design</h2>
          <p className="text-xs text-chalk-dim">
            <strong className="text-chalk">Uploaded on Save:</strong> SQL text and title only.{' '}
            <strong className="text-chalk">Never leaves your tab:</strong> query execution and result rows.
          </p>
        </div>
        <Link to="/new">
          <Button variant="secondary" size="sm">
            Try it now
          </Button>
        </Link>
      </Card>

      {/* Try an example */}
      <section className="space-y-4">
        <h2 className="text-xs font-semibold tracking-wider text-chalk-dim uppercase">Try an example</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {PRESETS.map((p) => (
            <Link key={p.id} to={`/new?preset=${encodeURIComponent(p.id)}`} className="block rounded-sm border border-rule bg-ink-900/90 p-5 transition-colors hover:border-chalk-dim">
              <h3 className="text-sm font-medium text-chalk">{p.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-chalk-dim">{p.blurb}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
