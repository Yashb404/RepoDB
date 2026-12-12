import { Link } from './Link';

export function Logo({ showName = true }: { showName?: boolean }) {
  return (
    <Link to="/" className="flex items-center rounded-md text-[15px] font-semibold tracking-tight text-fg">
      {!showName && (
        <span
          aria-hidden="true"
          className="flex size-6 items-center justify-center rounded-md border border-border bg-surface-2 font-code text-xs font-semibold text-brand-fg"
        >
          R
        </span>
      )}
      <span className={showName ? '' : 'sr-only'}>RepoDB</span>
    </Link>
  );
}
