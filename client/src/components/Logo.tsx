import { Link } from './Link';

// The RepoDB mark: a stacked database cylinder in the brand green, then the name.
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className="shrink-0 text-brand">
      <rect x="1" y="1" width="22" height="22" rx="6" className="fill-brand/15" />
      <ellipse cx="12" cy="7.5" rx="6" ry="2.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6 7.5v9c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4v-9" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M6 12c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function Logo({ showName = true }: { showName?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2 rounded-md text-[15px] font-semibold tracking-tight text-fg">
      <LogoMark />
      <span className={showName ? '' : 'sr-only'}>RepoDB</span>
    </Link>
  );
}
