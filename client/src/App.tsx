import { lazy, Suspense, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { EngineBadge } from './components/EngineBadge';
import { Link } from './components/Link';
import { Notice } from './components/Notice';
import { PublicLayout } from './components/PublicLayout';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import { parseAuthError } from './core/auth';
import type { Flash } from './core/flash';
import { useLinkNotice, useToasts } from './core/hooks';
import { dashboardPath, useRoute } from './core/route';
import type { EngineStatus } from './core/runner/engine';
import { isTypingTarget } from './core/shortcuts';
import { dismissToast } from './core/toast';
import { Toaster, WorkspaceSkeleton } from './ui';
import { AccountPage } from './pages/AccountPage';
import { DashboardPage } from './pages/DashboardPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { LandingPage } from './pages/LandingPage';
import { NotFound } from './pages/NotFound';
import { ProposalsInboxPage } from './pages/ProposalsInboxPage';
import { SecurityPage } from './pages/SecurityPage';

const WorkspaceShell = lazy(() => import('./components/WorkspaceShell'));

export function App() {
  const route = useRoute();
  const linkNotice = useLinkNotice();
  const toasts = useToasts();
  const [flash, setFlash] = useState<Flash | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(() => parseAuthError(window.location.search));
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!authError) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('auth_error')) {
      url.searchParams.delete('auth_error');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, [authError]);

  const showEngine =
    route.page === 'playground' ||
    route.page === 'local' ||
    (route.page === 'blueprint' && route.tab === 'sql');
  const currentPath = window.location.pathname + window.location.search;

  const notices = (
    <>
      {authError && (
        <Notice actionLabel="Dismiss" onAction={() => setAuthError(null)} onDismiss={() => setAuthError(null)}>
          {authError}
        </Notice>
      )}
      {linkNotice.show && route.page !== 'dashboard' && (
        <Notice actionLabel="Dismiss" onAction={linkNotice.dismiss} onDismiss={linkNotice.dismiss}>
          {linkNotice.pendingCount} blueprint{linkNotice.pendingCount === 1 ? " in this browser isn't" : "s in this browser aren't"} linked to your account.{' '}
          <Link to={dashboardPath} className="font-medium text-brand-fg underline underline-offset-4">
            Review in Dashboard
          </Link>
        </Notice>
      )}
    </>
  );

  if (route.page === 'landing' || route.page === 'how' || route.page === 'security') {
    return (
      <>
        <PublicLayout route={route} returnTo={currentPath} notices={notices}>
          {route.page === 'landing' && <LandingPage />}
          {route.page === 'how' && <HowItWorksPage />}
          {route.page === 'security' && <SecurityPage />}
        </PublicLayout>
        <Toaster toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const workspace = route.page === 'playground' || route.page === 'blueprint' || route.page === 'local';

  return (
    <>
      <AppShell
        route={route}
        returnTo={currentPath}
        wide={workspace}
        topRight={showEngine && engineStatus ? <EngineBadge status={engineStatus} /> : null}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      >
        <div className="flex flex-1 flex-col gap-4">
          {notices}
          {workspace && (
            <Suspense fallback={<WorkspaceSkeleton />}>
              <WorkspaceShell route={route} flash={flash} onFlash={setFlash} onStatus={setEngineStatus} />
            </Suspense>
          )}
          {route.page === 'dashboard' && <DashboardPage />}
          {route.page === 'proposals' && <ProposalsInboxPage />}
          {route.page === 'account' && <AccountPage />}
          {route.page === 'missing' && <NotFound />}
        </div>
      </AppShell>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
