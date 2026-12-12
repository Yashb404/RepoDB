import { Keyboard, LayoutDashboard, Menu as MenuIcon, PanelLeft, Plus, SquareTerminal, UserRound, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../core/auth';
import { usePersistentFlag } from '../core/hooks';
import { accountPath, dashboardPath, playgroundPath, type Route } from '../core/route';
import { buttonClasses, GitHubMark } from '../ui';
import { SignInLink, UserMenu } from './AccountControls';
import { Link } from './Link';
import { Logo } from './Logo';
import { ThemeSwitch } from './ThemeSwitch';

const ROUTE_LABEL: Record<Route['page'], string> = {
  landing: 'Home',
  how: 'How it works',
  security: 'Security',
  playground: 'Playground',
  blueprint: 'Blueprint',
  dashboard: 'Dashboard',
  account: 'Account',
  local: 'Local link',
  missing: 'Not found',
};

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  active: (route: Route) => boolean;
}

const NAV: NavItem[] = [
  { to: dashboardPath, label: 'Dashboard', icon: LayoutDashboard, active: (r) => r.page === 'dashboard' },
  { to: playgroundPath(), label: 'Playground', icon: SquareTerminal, active: (r) => r.page === 'playground' || r.page === 'local' },
];
const ACCOUNT_NAV: NavItem = { to: accountPath, label: 'Account', icon: UserRound, active: (r) => r.page === 'account' };

/**
 * Every page except the landing page: a left sidebar (a drawer below 1024px) and a slim top bar.
 * `wide` pages (the SQL workspace) use the full width; the rest are centred.
 */
export function AppShell({
  route,
  returnTo,
  topRight,
  wide,
  onOpenShortcuts,
  children,
}: {
  route: Route;
  returnTo: string;
  topRight?: ReactNode;
  wide: boolean;
  onOpenShortcuts?: () => void;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = usePersistentFlag('repodb:sidebar-collapsed:v1', false);
  // The drawer belongs to the route it was opened on, so any navigation closes it.
  const [drawerRoute, setDrawerRoute] = useState<Route | null>(null);
  const drawerOpen = drawerRoute === route;
  const openDrawerRef = useRef<HTMLButtonElement>(null);
  const closeDrawerRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLElement>(null);
  const setDrawerOpen = (open: boolean) => {
    setDrawerRoute(open ? route : null);
    if (!open) requestAnimationFrame(() => openDrawerRef.current?.focus());
  };
  useEffect(() => {
    if (!drawerOpen) return;
    closeDrawerRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerRoute(null);
        requestAnimationFrame(() => openDrawerRef.current?.focus());
        return;
      }
      if (e.key !== 'Tab' || !drawerPanelRef.current) return;
      const focusable = drawerPanelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  return (
    <div className="flex min-h-dvh">
      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 border-r border-border bg-sidebar transition-[width] duration-200 lg:block ${collapsed ? 'w-14' : 'w-60'}`}
      >
        <Sidebar route={route} returnTo={returnTo} collapsed={collapsed} onOpenShortcuts={onOpenShortcuts} />
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside ref={drawerPanelRef} role="dialog" aria-modal="true" aria-label="Navigation menu" className="absolute inset-y-0 left-0 w-64 border-r border-border bg-sidebar shadow-card">
            <button
              ref={closeDrawerRef}
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="absolute top-3 right-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg"
            >
              <X size={16} aria-hidden="true" />
            </button>
            <Sidebar route={route} returnTo={returnTo} collapsed={false} onOpenShortcuts={onOpenShortcuts} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-bg/85 px-3 backdrop-blur lg:px-4">
          <button
            ref={openDrawerRef}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg lg:hidden"
          >
            <MenuIcon size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={collapsed}
            className="hidden size-8 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg lg:inline-flex"
          >
            <PanelLeft size={16} aria-hidden="true" />
          </button>
          <span className="text-[13px] font-medium text-fg-muted">{ROUTE_LABEL[route.page]}</span>

          <div className="ml-auto flex items-center gap-2">
            {topRight}
            {route.page !== 'playground' && (
              <Link to={playgroundPath()} className={`${buttonClasses('primary', 'sm')} gap-1.5`}>
                <Plus size={14} aria-hidden="true" />
                <span className="hidden sm:inline">New blueprint</span>
                <span className="sm:hidden">New</span>
              </Link>
            )}
          </div>
        </header>

        <main className={`flex flex-1 flex-col ${wide ? 'px-3 py-4 lg:px-5' : 'mx-auto w-full max-w-6xl px-4 py-8 lg:px-8'}`}>
          {children}
        </main>
      </div>
    </div>
  );
}

function Sidebar({
  route,
  returnTo,
  collapsed,
  onOpenShortcuts,
}: {
  route: Route;
  returnTo: string;
  collapsed: boolean;
  onOpenShortcuts?: () => void;
}) {
  const { enabled, user } = useAuth();
  const items = user ? [...NAV, ACCOUNT_NAV] : NAV;

  return (
    <div className="flex h-full flex-col gap-1 p-2">
      <div className={`flex h-10 items-center ${collapsed ? 'justify-center' : 'px-2'}`}>
        <Logo showName={!collapsed} />
      </div>

      <nav aria-label="Main navigation" className="mt-3 flex flex-col gap-0.5">
        {!collapsed && <p className="px-2.5 pb-1 text-[11px] font-medium text-fg-subtle">Workspace</p>}
        {items.map(({ to, label, icon: Icon, active }) => {
          const current = active(route);
          return (
            <Link
              key={to}
              to={to}
              aria-current={current ? 'page' : undefined}
              title={collapsed ? label : undefined}
              className={`flex h-8 items-center gap-2.5 rounded-md text-[13px] transition-colors ${collapsed ? 'justify-center' : 'px-2.5'} ${
                current ? 'bg-surface-2 font-medium text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
              }`}
            >
              <Icon size={16} aria-hidden="true" className={current ? 'text-brand' : ''} />
              <span className={collapsed ? 'sr-only' : ''}>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-border pt-2">
        {onOpenShortcuts && (
          <button
            type="button"
            title={collapsed ? 'Keyboard shortcuts' : undefined}
            onClick={onOpenShortcuts}
            className={`flex h-8 cursor-pointer items-center gap-2.5 rounded-md text-[13px] text-fg-muted hover:bg-surface-2 hover:text-fg ${collapsed ? 'justify-center' : 'px-2.5'}`}
          >
            <Keyboard size={15} aria-hidden="true" />
            <span className={collapsed ? 'sr-only' : ''}>Keyboard shortcuts</span>
          </button>
        )}
        <a
          href="https://github.com/Yashb404/RepoDB"
          title={collapsed ? 'Source on GitHub' : undefined}
          className={`flex h-8 items-center gap-2.5 rounded-md text-[13px] text-fg-muted hover:bg-surface-2 hover:text-fg ${collapsed ? 'justify-center' : 'px-2.5'}`}
        >
          <GitHubMark size={15} />
          <span className={collapsed ? 'sr-only' : ''}>Source on GitHub</span>
        </a>
        <div className={collapsed ? 'flex justify-center' : 'flex items-center justify-between px-2.5'}>
          {!collapsed && <span className="text-[12px] text-fg-subtle">Theme</span>}
          <ThemeSwitch compact={collapsed} />
        </div>
        {enabled && !user && (
          <div className={collapsed ? 'flex justify-center' : '[&>a]:w-full'}>
            <SignInLink returnTo={returnTo} compact={collapsed} />
          </div>
        )}
        {enabled && user && (
          <div className={collapsed ? 'flex justify-center' : ''}>
            <UserMenu user={user} returnTo={returnTo} placement="above" align="left" variant={collapsed ? 'icon' : 'row'} />
          </div>
        )}
      </div>
    </div>
  );
}
