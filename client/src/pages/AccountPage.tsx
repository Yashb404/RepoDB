import { useEffect, useState } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { signInHref } from '../core/auth';
import { useAccount } from '../core/hooks';
import { accountPath, landingPath, navigate } from '../core/route';
import { Avatar, Button, Card, ConfirmDangerDialog, PageHeader } from '../ui';
import { NotFound } from './NotFound';

export function AccountPage() {
  const { enabled, loading, user, count, busy, error, signOut, deleteAccount, refreshAuth } = useAccount();
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user && enabled) {
      window.location.href = signInHref(accountPath);
    }
  }, [loading, user, enabled]);

  if (loading) return <p className="label px-1 py-6">Loading account…</p>;
  if (!enabled) return <NotFound />;
  if (!user) return <p className="label px-1 py-6">Redirecting to sign-in…</p>;

  async function handleDelete() {
    const ok = await deleteAccount();
    if (!ok) return;
    setConfirmOpen(false);
    navigate(landingPath);
    await refreshAuth();
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Account settings" subtitle="Manage your GitHub-linked RepoDB account." />
      {error && <ErrorBanner error={error} />}

      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar login={user.login} avatarUrl={user.avatarUrl} size={44} />
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-chalk">
              @{user.login} {user.name ? <span className="text-chalk-dim">({user.name})</span> : null}
            </p>
            <p className="text-xs text-chalk-dim">
              Signed in with GitHub · {count === null ? '…' : `${count} blueprint${count === 1 ? '' : 's'} owned`}
            </p>
          </div>
        </div>
        <Button variant="secondary" onClick={() => void signOut().then(() => navigate(landingPath))}>
          Sign out
        </Button>
      </Card>

      <Card className="space-y-3 border-fault/40">
        <h2 className="text-sm font-semibold text-fault">Danger zone</h2>
        <p className="text-xs leading-relaxed text-chalk-dim">
          Deleting your account removes your profile and signs you out everywhere. Your blueprints remain live until they expire, and their owner keys keep working.
        </p>
        <Button variant="danger" onClick={() => setConfirmOpen(true)}>
          Delete account
        </Button>
      </Card>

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
