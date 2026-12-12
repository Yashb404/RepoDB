import { Database } from 'lucide-react';
import { Link } from '../components/Link';
import { playgroundPath } from '../core/route';
import { buttonClasses } from '../ui';

// One message for unknown paths and for blueprints that never existed, expired or were deleted:
// the server deliberately does not tell those apart, so neither does the page.
export function NotFound() {
  return (
    <section className="mx-auto mt-16 flex max-w-md flex-col items-center px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl border border-border bg-surface text-fg-subtle">
        <Database size={22} aria-hidden="true" />
      </span>
      <p className="mt-5 font-code text-xs text-brand-fg">404</p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight text-fg">Nothing on this sheet</h2>
      <p className="mt-2 text-[13px] leading-relaxed text-fg-muted">This link doesn’t exist, has expired, or was deleted by its owner.</p>
      <Link to={playgroundPath()} className={`${buttonClasses('primary')} mt-6`}>
        Start a new one
      </Link>
    </section>
  );
}
