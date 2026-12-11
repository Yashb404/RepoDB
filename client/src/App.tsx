import { lazy, Suspense, useEffect, useState } from 'react';
import { Header } from './components/Header';
import { Link } from './components/Link';
import { Notice } from './components/Notice';
import { parseAuthError } from './core/auth';
import type { Flash } from './core/flash';
import { useLinkNotice } from './core/hooks';
import { dashboardPath, useRoute } from './core/route';
import type { EngineStatus } from './core/runner/engine';
import { AccountPage } from './pages/AccountPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { NotFound } from './pages/NotFound';

const WorkspaceShell = lazy(() => import('./components/WorkspaceShell'));

export function App() {
  const route = useRoute();
  const linkNotice = useLinkNotice();
  const [flash, setFlash] = useState<Flash | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(() => parseAuthError(window.location.search));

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

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col gap-6 px-5 pt-6 pb-24 lg:px-8 lg:pb-8">
      <Header status={engineStatus} showEngine={showEngine} currentPath={currentPath} />

      {authError && (
        <Notice actionLabel="Dismiss" onAction={() => setAuthError(null)} onDismiss={() => setAuthError(null)}>
          {authError}
        </Notice>
      )}

      {linkNotice.show && route.page !== 'dashboard' && (
        <Notice actionLabel="Dismiss" onAction={linkNotice.dismiss} onDismiss={linkNotice.dismiss}>
          {linkNotice.pendingCount} blueprint{linkNotice.pendingCount === 1 ? " in this browser isn't" : "s in this browser aren't"} linked to your account.{' '}
          <Link to={dashboardPath} className="text-signal-soft underline underline-offset-4">
            Review in Dashboard
          </Link>
        </Notice>
      )}

      {route.page === 'landing' && <LandingPage />}
      {(route.page === 'playground' || route.page === 'blueprint' || route.page === 'local') && (
        <Suspense fallback={<p className="label px-1 py-6">Loading workspace…</p>}>
          <WorkspaceShell route={route} flash={flash} onFlash={setFlash} onStatus={setEngineStatus} />
        </Suspense>
      )}
      {route.page === 'dashboard' && <DashboardPage />}
      {route.page === 'account' && <AccountPage />}
      {route.page === 'missing' && <NotFound />}

      {route.page === 'landing' && (
        <footer className="mt-auto flex flex-wrap justify-between gap-2 border-t border-rule pt-4 text-[10.5px] text-chalk-faint">
          <span>Postgres compiled to WebAssembly (PGlite). Every run starts from an empty database.</span>
          <a className="underline decoration-dotted underline-offset-4 hover:text-chalk-dim" href="https://github.com/Yashb404/RepoDB">
            source
          </a>
        </footer>
      )}
    </div>
  );
}
