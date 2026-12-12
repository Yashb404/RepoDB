import {
  Database,
  GitPullRequest,
  HelpCircle,
  LayoutDashboard,
  Menu as MenuIcon,
  PanelLeft,
  Pin,
  PinOff,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../core/auth';
import { sortBlueprints } from '../core/dashboard';
import { useDashboard, useOpenProposalCount, usePersistentFlag, usePins, useRecent, useWelcome } from '../core/hooks';
import { isTypingTarget } from '../core/shortcuts';
import {
  accountPath,
  blueprintPath,
  dashboardPath,
  howItWorksPath,
  myProposalsPath,
  playgroundPath,
  securityPath,
  type Route,
} from '../core/route';
import { Badge, buttonClasses, Kbd, Menu, menuItemClasses } from '../ui';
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
  proposals: 'Proposals',
  account: 'Settings',
  local: 'Local link',
  missing: 'Not found',
};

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
  const welcome = useWelcome();
  // The drawer belongs to the route it was opened on, so any navigation closes it.
  const [drawerRoute, setDrawerRoute] = useState<Route | null>(null);
  const drawerOpen = drawerRoute === route;
  const openDrawerRef = useRef<HTMLButtonElement>(null);
  const closeDrawerRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const setDrawerOpen = (open: boolean) => {
    setDrawerRoute(open ? route : null);
    if (!open) requestAnimationFrame(() => openDrawerRef.current?.focus());
  };

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        if (isTypingTarget(e.target) && e.target !== searchInputRef.current) return;
        e.preventDefault();
        if (collapsed) setCollapsed(false);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [collapsed, setCollapsed]);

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
      const focusable = drawerPanelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])');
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
        <Sidebar
          route={route}
          returnTo={returnTo}
          collapsed={collapsed}
          onOpenShortcuts={onOpenShortcuts}
          searchInputRef={searchInputRef}
          welcome={welcome}
        />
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
            <Sidebar route={route} returnTo={returnTo} collapsed={false} onOpenShortcuts={onOpenShortcuts} welcome={welcome} />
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

        {welcome.visible && collapsed && (
          <WelcomePrompt className="mx-4 mt-3 hidden max-w-lg lg:block" onSeen={welcome.markSeen} />
        )}
        {welcome.visible && <WelcomePrompt className="mx-3 mt-3 lg:hidden" onSeen={welcome.markSeen} />}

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
  searchInputRef,
  welcome,
}: {
  route: Route;
  returnTo: string;
  collapsed: boolean;
  onOpenShortcuts?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  welcome: { visible: boolean; markSeen: () => void };
}) {
  const { enabled, user } = useAuth();
  const { items, localEntries } = useDashboard({ includeActivity: false, refreshKey: route });
  const openProposalTotal = useOpenProposalCount(route);
  const { pinned, toggle: togglePin } = usePins();
  const recent = useRecent(20);
  const [query, setQuery] = useState('');

  const sortedOwn = useMemo(() => sortBlueprints(items, 'updated', pinned), [items, pinned]);
  const filteredOwn = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = q ? sortedOwn.filter((b) => b.title.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)) : sortedOwn;
    return matched.slice(0, 10);
  }, [sortedOwn, query]);

  const ownedSlugs = useMemo(() => {
    const set = new Set(items.map((i) => i.slug));
    for (const e of localEntries) set.add(e.slug);
    return set;
  }, [items, localEntries]);

  const recentOthers = useMemo(
    () => recent.filter((r) => !ownedSlugs.has(r.slug)).slice(0, 5),
    [recent, ownedSlugs],
  );

  const currentBlueprint = route.page === 'blueprint' ? sortedOwn.find((b) => b.slug === route.slug) ?? null : null;

  return (
    <div className="flex h-full flex-col gap-3 p-2">
      <div className="space-y-2">
        <div className={`flex h-9 items-center ${collapsed ? 'justify-center' : 'px-2'}`}>
          <Logo showName={!collapsed} />
        </div>

        {!collapsed && (
          <div className="relative">
            <Search size={13} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-subtle" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a blueprint…"
              aria-label="Find a blueprint"
              className="h-8 w-full rounded-md border border-border bg-surface pr-12 pl-8 text-xs text-fg placeholder:text-fg-subtle focus:border-brand focus:outline-none"
            />
            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">
              <Kbd>Ctrl K</Kbd>
            </span>
          </div>
        )}
      </div>

      <nav aria-label="Main navigation" className="flex shrink-0 flex-col gap-1">
        <Link
          to={playgroundPath()}
          title={collapsed ? 'New query' : undefined}
          aria-label="New query"
          aria-current={route.page === 'playground' ? 'page' : undefined}
          className={`${buttonClasses('primary', 'sm')} ${collapsed ? 'mx-auto size-8 justify-center px-0' : 'w-full justify-start gap-2'}`}
        >
          <Plus size={15} aria-hidden="true" />
          <span className={collapsed ? 'sr-only' : ''}>New query</span>
        </Link>

        <Link
          to={dashboardPath}
          title={collapsed ? 'Dashboard' : undefined}
          aria-current={route.page === 'dashboard' ? 'page' : undefined}
          className={`flex h-8 items-center gap-2.5 rounded-md text-[13px] transition-colors ${collapsed ? 'justify-center' : 'px-2.5'} ${
            route.page === 'dashboard' ? 'bg-surface-2 font-medium text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
          }`}
        >
          <LayoutDashboard size={16} aria-hidden="true" className={route.page === 'dashboard' ? 'text-brand' : ''} />
          <span className={collapsed ? 'sr-only' : ''}>Dashboard</span>
        </Link>

        {user && (
          <Link
            to={myProposalsPath}
            title={collapsed ? (openProposalTotal > 0 ? `Proposals (${openProposalTotal})` : 'Proposals') : undefined}
            aria-current={route.page === 'proposals' ? 'page' : undefined}
            className={`flex h-8 items-center gap-2.5 rounded-md text-[13px] transition-colors ${collapsed ? 'justify-center' : 'px-2.5'} ${
              route.page === 'proposals' ? 'bg-surface-2 font-medium text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
            }`}
          >
            <GitPullRequest size={16} aria-hidden="true" className={route.page === 'proposals' ? 'text-brand' : ''} />
            <span className={collapsed ? 'sr-only' : 'flex-1 truncate'}>Proposals</span>
            {!collapsed && openProposalTotal > 0 && <Badge tone="accent">{openProposalTotal}</Badge>}
          </Link>
        )}
      </nav>

      {collapsed ? (
        currentBlueprint && (
          <div className="flex justify-center border-t border-border pt-2">
            <Link
              to={blueprintPath(currentBlueprint.slug)}
              title={currentBlueprint.title}
              aria-label={currentBlueprint.title}
              aria-current="page"
              className="flex size-8 items-center justify-center rounded-md bg-surface-2 text-brand"
            >
              <Database size={15} aria-hidden="true" />
            </Link>
          </div>
        )
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 border-t border-border pt-2">
          <div className="flex min-h-0 flex-1 flex-col">
            <p className="shrink-0 px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">Your blueprints</p>
            {items.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-fg-subtle">Nothing saved yet. Run something and press Save.</p>
            ) : filteredOwn.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-fg-subtle">No matching blueprints</p>
            ) : (
              <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
                {filteredOwn.map((bp) => {
                  const active = route.page === 'blueprint' && route.slug === bp.slug;
                  const isPinned = pinned.has(bp.slug);
                  return (
                    <li key={bp.slug} className="group relative flex items-center">
                      <Link
                        to={blueprintPath(bp.slug)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md pr-7 pl-2.5 text-[13px] transition-colors ${
                          active ? 'bg-surface-2 font-medium text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                        }`}
                      >
                        <Database size={13} aria-hidden="true" className={active ? 'shrink-0 text-brand' : 'shrink-0 text-fg-subtle'} />
                        <span className="min-w-0 flex-1 truncate">{bp.title}</span>
                        <Badge>rev {bp.latestRev}</Badge>
                      </Link>
                      <button
                        type="button"
                        aria-pressed={isPinned}
                        aria-label={isPinned ? `Unpin ${bp.title}` : `Pin ${bp.title}`}
                        onClick={() => togglePin(bp.slug)}
                        className={`absolute right-1 flex size-6 cursor-pointer items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 ${
                          isPinned ? 'text-brand opacity-100' : 'text-fg-subtle hover:text-fg'
                        }`}
                      >
                        {isPinned ? <PinOff size={12} aria-hidden="true" /> : <Pin size={12} aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {items.length > 0 && (
              <Link to={dashboardPath} className="mt-1 shrink-0 px-2.5 py-1 text-xs font-medium text-fg-muted hover:text-fg">
                View all ({items.length})
              </Link>
            )}
          </div>

          {recentOthers.length > 0 && (
            <div className="shrink-0 border-t border-border pt-2">
              <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">Recently viewed</p>
              <ul className="space-y-0.5">
                {recentOthers.map((entry) => {
                  const active = route.page === 'blueprint' && route.slug === entry.slug;
                  return (
                    <li key={entry.slug}>
                      <Link
                        to={blueprintPath(entry.slug)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex h-7 items-center justify-between gap-2 rounded-md px-2.5 text-[12.5px] transition-colors ${
                          active ? 'bg-surface-2 font-medium text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                        }`}
                      >
                        <span className="min-w-0 truncate">{entry.title}</span>
                        <Badge>rev {entry.rev}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="mt-auto flex shrink-0 flex-col gap-2 border-t border-border pt-2">
        {welcome.visible && !collapsed && <WelcomePrompt className="mb-1" onSeen={welcome.markSeen} />}
        {enabled && !user && !collapsed && (
          <div className="space-y-2 rounded-lg border border-border bg-surface p-2.5">
            <Link to={accountPath} className="block space-y-0.5 rounded hover:opacity-90">
              <p className="text-xs font-medium text-fg">Guest session</p>
              <p className="text-[11px] text-fg-subtle">
                {localEntries.length} key{localEntries.length === 1 ? '' : 's'} in this browser
              </p>
            </Link>
            <div className="[&>a]:w-full">
              <SignInLink returnTo={returnTo} />
            </div>
          </div>
        )}
        {enabled && !user && collapsed && (
          <div className="flex justify-center">
            <SignInLink returnTo={returnTo} compact />
          </div>
        )}
        {enabled && user && (
          <div className={collapsed ? 'flex justify-center' : ''}>
            <UserMenu user={user} returnTo={returnTo} placement="above" align="left" variant={collapsed ? 'icon' : 'row'} />
          </div>
        )}

        <div className={`flex items-center ${collapsed ? 'flex-col gap-1' : 'justify-between px-1'}`}>
          <Menu
            trigger={<HelpCircle size={15} />}
            triggerAriaLabel="Help menu"
            triggerClassName="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg"
            align="left"
            placement="above"
          >
            {(close) => (
              <>
                <Link to={howItWorksPath} role="menuitem" className={menuItemClasses} onClick={close}>
                  How it works
                </Link>
                <Link to={securityPath} role="menuitem" className={menuItemClasses} onClick={close}>
                  Security
                </Link>
                {onOpenShortcuts && (
                  <button
                    type="button"
                    role="menuitem"
                    className={menuItemClasses}
                    onClick={() => {
                      onOpenShortcuts();
                      close();
                    }}
                  >
                    Keyboard shortcuts
                  </button>
                )}
                <a
                  href="https://github.com/Yashb404/RepoDB"
                  target="_blank"
                  rel="noreferrer"
                  role="menuitem"
                  className={menuItemClasses}
                  onClick={close}
                >
                  Source on GitHub
                </a>
              </>
            )}
          </Menu>
          <ThemeSwitch compact />
        </div>
      </div>
    </div>
  );
}

function WelcomePrompt({ className = '', onSeen }: { className?: string; onSeen: () => void }) {
  return (
    <aside className={`rounded-lg border border-border bg-surface p-2.5 ${className}`} aria-label="Welcome to RepoDB">
      <p className="text-xs font-semibold text-fg">New to RepoDB?</p>
      <p className="mt-0.5 text-xs text-fg-muted">Take the 2-minute tour.</p>
      <div className="mt-2 flex items-center gap-2">
        <Link
          to={howItWorksPath}
          onClick={onSeen}
          className="inline-flex h-7 items-center rounded-md bg-brand px-2.5 text-xs font-medium text-on-brand hover:bg-brand-hover"
        >
          Open the tour
        </Link>
        <button type="button" onClick={onSeen} className="h-7 cursor-pointer rounded-md px-2 text-xs text-fg-muted hover:bg-surface-2 hover:text-fg">
          Dismiss
        </button>
      </div>
    </aside>
  );
}
