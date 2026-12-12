import { LogOut } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { signInHref } from '../core/auth';
import { useAccount } from '../core/hooks';
import { accountPath, dashboardPath, landingPath, navigate } from '../core/route';
import { Avatar, Button, ConfirmDangerDialog, GitHubMark, Skeleton, SkeletonRegion } from '../ui';
import { NotFound } from './NotFound';

export function AccountPage() {
  const { enabled, loading, user, count, busy, error, signOut, deleteAccount, refreshAuth } = useAccount();
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user && enabled) window.location.href = signInHref(accountPath);
  }, [loading, user, enabled]);

  if (loading) {
    return (
      <SkeletonRegion label="Loading account" className="max-w-3xl space-y-6">
        <Skeleton className="h-8 w-32" />
        <div className="flex items-center gap-5 rounded-xl border border-border bg-surface p-5">
          <Skeleton className="size-12 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        </div>
        <Skeleton className="h-28 w-full rounded-xl" />
      </SkeletonRegion>
    );
  }
  if (!enabled) return <NotFound />;
  if (!user) return <p className="py-6 text-[13px] text-fg-muted">Redirecting to sign-in…</p>;

  async function handleDelete() {
    if (!(await deleteAccount())) return;
    setConfirmOpen(false);
    navigate(landingPath);
    await refreshAuth();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-fg">Account</h1>
      {error && <ErrorBanner error={error} />}

      <section aria-label="Profile" className="flex flex-wrap items-center gap-5 rounded-xl border border-border bg-surface p-5">
        <Avatar login={user.login} avatarUrl={user.avatarUrl} size={64} />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-lg font-semibold text-fg">{user.name ?? `@${user.login}`}</p>
          <p className="flex items-center gap-1.5 text-[13px] text-fg-muted">
            <GitHubMark size={14} />@{user.login}
          </p>
        </div>
        <Button variant="secondary" onClick={() => void signOut().then(() => navigate(landingPath))}>
          <LogOut size={14} aria-hidden="true" />
          Sign out
        </Button>
      </section>

      <Section title="Blueprints" description="Blueprints linked to this account. You can edit them from any device you sign in on.">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-3xl font-semibold tracking-tight text-fg tabular-nums">{count === null ? '…' : count}</p>
          <Link to={dashboardPath} className="text-[13px] font-medium text-brand-fg underline underline-offset-4">
            Open dashboard
          </Link>
        </div>
      </Section>

      <Section title="Privacy" description="What RepoDB keeps about you.">
        <ul className="space-y-1.5 text-[13px] text-fg-muted">
          <li>Your GitHub id, login, display name, avatar link and last sign-in time.</li>
          <li>Your name is shown on a blueprint only when you turn it on in that blueprint’s settings.</li>
          <li>SQL runs in your browser. The server stores only the SQL text you save.</li>
        </ul>
      </Section>

      <div className="overflow-hidden rounded-xl border border-danger/40">
        <h2 className="border-b border-danger/30 bg-danger/5 px-5 py-3 text-sm font-semibold text-danger">Danger zone</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 bg-surface px-5 py-4">
          <div className="max-w-lg">
            <p className="text-[13px] font-medium text-fg">Delete your account</p>
            <p className="text-xs text-fg-muted">
              Removes your profile and signs you out everywhere. Your blueprints stay live until they expire, and their owner keys keep working.
            </p>
          </div>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            Delete account
          </Button>
        </div>
      </div>

      <ConfirmDangerDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete your account?"
        description="Your GitHub profile and all active sessions will be deleted. Blueprints you created remain accessible, and their owner keys still work."
        confirmWord={user.login}
        confirmLabel="Delete account"
        busy={busy}
        onConfirm={handleDelete}
      />
    </div>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-surface">
      <div className="border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        <p className="mt-0.5 text-xs text-fg-muted">{description}</p>
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}
