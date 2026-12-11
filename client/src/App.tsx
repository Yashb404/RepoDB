import { lazy, Suspense, useEffect, useState } from 'react';
import { dismissLinkBanner, parseAuthError, readDismissedLinkSet, shouldShowLinkBanner, useAuth } from './auth';
import { Header } from './components/Header';
import { Link } from './components/Link';
import { Notice } from './components/Notice';
import type { Flash } from './flash';
import { listOwned } from './ownership';
import { AccountPage } from './pages/AccountPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { NotFound } from './pages/NotFound';
import { useRoute } from './route';
import type { EngineStatus } from './runner/engine';

const WorkspaceShell = lazy(() => import('./components/WorkspaceShell'));

export function App() {
  const route = useRoute();
  const { user } = useAuth();
  const [flash, setFlash] = useState<Flash | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(() => parseAuthError(window.location.search));
  const [dismissedKey, setDismissedKey] = useState<string | null>(() => readDismissedLinkSet());

  useEffect(() => {
    if (!authError) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('auth_error')) {
      url.searchParams.delete('auth_error');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, [authError]);

  const localSlugs = listOwned().map((e) => e.slug);
  const showLinkNotice = shouldShowLinkBanner(user, localSlugs, dismissedKey);
  const showEngine = route.page === 'playground' || (route.page === 'blueprint' && route.tab === 'sql');
  const currentPath = window.location.pathname + window.location.search;

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1480px] flex-col gap-6 px-5 pt-6 pb-24 lg:px-8 lg:pb-8">
      <Header status={engineStatus} showEngine={showEngine} currentPath={currentPath} />

      {authError && (
        <Notice actionLabel="Dismiss" onAction={() => setAuthError(null)} onDismiss={() => setAuthError(null)}>
          {authError}
        </Notice>
      )}

      {showLinkNotice && route.page !== 'dashboard' && (
        <Notice
          actionLabel="Dismiss"
          onAction={() => {
            dismissLinkBanner(localSlugs);
            setDismissedKey([...localSlugs].sort().join(','));
          }}
          onDismiss={() => {
            dismissLinkBanner(localSlugs);
            setDismissedKey([...localSlugs].sort().join(','));
          }}
        >
          {localSlugs.length} blueprint{localSlugs.length === 1 ? '' : 's'} in this browser aren&apos;t linked to your account.{' '}
          <Link to="/me" className="text-signal-soft underline underline-offset-4">
            Review in Dashboard
          </Link>
        </Notice>
      )}

      {route.page === 'landing' && <LandingPage />}
      {(route.page === 'playground' || route.page === 'blueprint') && (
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
