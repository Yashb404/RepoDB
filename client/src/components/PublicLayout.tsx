import type { ReactNode } from 'react';
import { dashboardPath, howItWorksPath, playgroundPath, securityPath, type Route } from '../core/route';
import { GitHubMark } from '../ui';
import { LandingNav } from './LandingNav';
import { Link } from './Link';
import { Logo } from './Logo';

/** The public pages (home, how it works, security): a top nav, the page, a footer. Never loads Postgres. */
export function PublicLayout({ route, returnTo, notices, children }: { route: Route; returnTo: string; notices: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <LandingNav route={route} returnTo={returnTo} />
      <div className="mx-auto w-full max-w-6xl px-5 empty:hidden lg:px-8 [&:not(:empty)]:pt-4">{notices}</div>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:grid-cols-[1fr_auto_auto] lg:px-8">
          <div className="space-y-2">
            <Logo />
            <p className="max-w-xs text-[13px] text-fg-muted">Postgres compiled to WebAssembly, running in your tab. Every run starts from an empty database.</p>
          </div>
          <FooterColumn
            title="Product"
            links={[
              { to: playgroundPath(), label: 'Playground' },
              { to: dashboardPath, label: 'Dashboard' },
              { to: howItWorksPath, label: 'How it works' },
            ]}
          />
          <FooterColumn title="Trust" links={[{ to: securityPath, label: 'Security & privacy' }]} external={{ href: 'https://github.com/Yashb404/RepoDB', label: 'Source on GitHub' }} />
        </div>
      </footer>
    </div>
  );
}

function FooterColumn({ title, links, external }: { title: string; links: { to: string; label: string }[]; external?: { href: string; label: string } }) {
  return (
    <div className="space-y-3 text-[13px]">
      <p className="font-medium text-fg">{title}</p>
      <ul className="space-y-2">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="text-fg-muted hover:text-fg">
              {l.label}
            </Link>
          </li>
        ))}
        {external && (
          <li>
            <a href={external.href} className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg">
              <GitHubMark size={13} />
              {external.label}
            </a>
          </li>
        )}
      </ul>
    </div>
  );
}
