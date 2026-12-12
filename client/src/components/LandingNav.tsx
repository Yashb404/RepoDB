import { Menu as MenuIcon, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../core/auth';
import { dashboardPath, howItWorksPath, playgroundPath, securityPath, type Route } from '../core/route';
import { preloadEngine } from '../core/runner/preload';
import { buttonClasses } from '../ui';
import { SignInLink, UserMenu } from './AccountControls';
import { Link } from './Link';
import { Logo } from './Logo';
import { ThemeSwitch } from './ThemeSwitch';

const LINKS: { to: string; label: string; page: Route['page'] | null }[] = [
  { to: howItWorksPath, label: 'How it works', page: 'how' },
  { to: securityPath, label: 'Security', page: 'security' },
  { to: dashboardPath, label: 'Dashboard', page: null },
];

/** Top bar of the public pages (no sidebar). Below 768px the links fold into a menu. */
export function LandingNav({ route, returnTo }: { route: Route; returnTo: string }) {
  const { enabled, user } = useAuth();
  const [menuRoute, setMenuRoute] = useState<Route | null>(null);
  const menuOpen = menuRoute === route; // any navigation closes it

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-8 px-5 lg:px-8">
        <Logo />
        <nav aria-label="Main navigation" className="hidden items-center gap-6 text-[13px] md:flex">
          {LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              aria-current={l.page === route.page ? 'page' : undefined}
              className={l.page === route.page ? 'font-medium text-fg' : 'text-fg-muted hover:text-fg'}
            >
              {l.label}
            </Link>
          ))}
          <a href="https://github.com/Yashb404/RepoDB" className="text-fg-muted hover:text-fg">
            GitHub
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeSwitch compact />
          <span className="hidden sm:contents">
            {enabled && !user && <SignInLink returnTo={returnTo} />}
            {enabled && user && <UserMenu user={user} returnTo={returnTo} />}
          </span>
          <Link to={playgroundPath()} onPointerEnter={preloadEngine} onFocus={preloadEngine} className={`${buttonClasses('primary')} hidden sm:inline-flex`}>
            Open playground
          </Link>
          <button
            type="button"
            onClick={() => setMenuRoute(menuOpen ? null : route)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg md:hidden"
          >
            {menuOpen ? <X size={18} aria-hidden="true" /> : <MenuIcon size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav aria-label="Menu" className="border-t border-border bg-bg px-5 py-3 md:hidden">
          <ul className="flex flex-col">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="flex h-11 items-center text-[15px] text-fg">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <a href="https://github.com/Yashb404/RepoDB" className="flex h-11 items-center text-[15px] text-fg">
                GitHub
              </a>
            </li>
          </ul>
          <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3 sm:hidden">
            <Link to={playgroundPath()} onPointerEnter={preloadEngine} onFocus={preloadEngine} className={`${buttonClasses('primary')} h-10 w-full`}>
              Open playground
            </Link>
            {enabled && !user && <SignInLink returnTo={returnTo} />}
            {enabled && user && <UserMenu user={user} returnTo={returnTo} align="left" />}
          </div>
        </nav>
      )}
    </header>
  );
}
