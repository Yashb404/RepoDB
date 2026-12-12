import { Download, LogOut, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { ThemeSwitch } from '../components/ThemeSwitch';
import { signInHref } from '../core/auth';
import { useAccount, useLocalProfile, usePersistentFlag, type LocalKeyEntry } from '../core/hooks';
import { accountPath, blueprintPath, dashboardPath, landingPath, navigate } from '../core/route';
import { toast } from '../core/toast';
import {
  Avatar,
  Badge,
  Button,
  buttonClasses,
  ConfirmDangerDialog,
  Dialog,
  EmptyState,
  GitHubMark,
  RelativeTime,
  SecretField,
  Skeleton,
  SkeletonRegion,
} from '../ui';

export function AccountPage() {
  const { enabled, loading, user, count, busy, error, signOut, deleteAccount, refreshAuth } = useAccount();
  const local = useLocalProfile();
  const [sidebarCollapsed, setSidebarCollapsed] = usePersistentFlag('repodb:sidebar-collapsed:v1', false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [confirmClearBrowser, setConfirmClearBrowser] = useState(false);
  const [pendingForget, setPendingForget] = useState<LocalKeyEntry | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (loading) {
    return (
      <SkeletonRegion label="Loading settings" className="max-w-3xl space-y-6">
        <Skeleton className="h-8 w-36" />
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

  async function handleDeleteAccount() {
    if (!(await deleteAccount())) return;
    setConfirmDeleteAccount(false);
    navigate(landingPath);
    await refreshAuth();
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-fg">{user ? 'Account' : 'This browser'}</h1>
      {error && <ErrorBanner error={error} />}

      {user ? (
        <>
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
        </>
      ) : (
        <Section title="Anonymous workspace" description="Owner keys stored locally in this browser.">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-6 text-[13px]">
              <div>
                <p className="text-xs text-fg-subtle">Owner keys stored</p>
                <p className="mt-0.5 text-2xl font-semibold text-fg tabular-nums">{local.entries.length}</p>
              </div>
              <div>
                <p className="text-xs text-fg-subtle">First key saved</p>
                <p className="mt-0.5 text-sm font-medium text-fg">
                  {local.firstSavedAt ? <RelativeTime iso={local.firstSavedAt} /> : 'None saved yet'}
                </p>
              </div>
            </div>
            {enabled && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-2/60 p-3.5 text-[13px]">
                <p className="text-fg-muted">Sign in with GitHub to keep these on every device. You can link them after signing in.</p>
                <a href={signInHref(accountPath)} className={`${buttonClasses('primary', 'sm')} gap-2`}>
                  <GitHubMark size={14} />
                  Sign in with GitHub
                </a>
              </div>
            )}
          </div>
        </Section>
      )}

      <Section
        title={user ? 'This browser · Owner keys' : 'Owner keys'}
        description="Keys saved on this device for anonymous or unlinked blueprints."
      >
        {local.entries.length === 0 ? (
          <EmptyState
            title="No owner keys in this browser"
            description="Saving a blueprint anonymously keeps its owner key here so you can save revisions and delete it."
          />
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {local.entries.map((entry) => (
              <div key={entry.slug} className="space-y-2.5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={blueprintPath(entry.slug)} className="text-sm font-medium text-fg hover:text-brand-fg hover:underline">
                        {entry.title}
                      </Link>
                      <Badge tone={entry.status === 'live' ? 'ok' : entry.status === 'unavailable' ? 'warn' : 'neutral'}>
                        {entry.status === 'live' ? 'Live' : entry.status === 'unavailable' ? 'Expired or deleted' : 'Checking…'}
                      </Badge>
                    </div>
                    <p className="text-xs text-fg-subtle">
                      <code className="font-code">{entry.slug}</code> · saved <RelativeTime iso={entry.savedAt} />
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setPendingForget(entry)}>
                    Forget
                  </Button>
                </div>
                <SecretField
                  label="Owner key"
                  value={entry.token}
                  onCopy={() => toast('Owner key copied', { tone: 'ok' })}
                />
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Back up and restore" description="Export or import owner keys as a JSON file.">
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5 text-xs text-fg">
            <ShieldAlert size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-warn" />
            <p className="font-medium">This file can edit and delete your blueprints. Keep it private.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={local.downloadBackup}>
              <Download size={14} aria-hidden="true" />
              Download backup
            </Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload size={14} aria-hidden="true" />
              Restore from file
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Restore keys backup file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                void file.text().then((raw) => {
                  local.restoreBackup(raw);
                });
              }}
            />
          </div>
          {local.restoreMessage && <p className="text-xs text-ok">{local.restoreMessage}</p>}
          {local.restoreError && <p className="text-xs text-danger">{local.restoreError}</p>}
        </div>
      </Section>

      <Section title="Preferences" description="Appearance and workspace layout saved in this browser.">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-fg">Theme</p>
              <p className="text-xs text-fg-muted">Light is the default for new visitors.</p>
            </div>
            <ThemeSwitch />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div>
              <p className="text-[13px] font-medium text-fg">Sidebar</p>
              <p className="text-xs text-fg-muted">Choose whether the desktop sidebar starts expanded or collapsed to icons.</p>
            </div>
            <Button
              size="sm"
              aria-pressed={sidebarCollapsed}
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            >
              {sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            </Button>
          </div>
        </div>
      </Section>

      <div className="overflow-hidden rounded-xl border border-danger/40">
        <h2 className="border-b border-danger/30 bg-danger/5 px-5 py-3 text-sm font-semibold text-danger">Danger zone</h2>
        <div className="divide-y divide-danger/20 bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="max-w-lg">
              <p className="text-[13px] font-medium text-fg">Clear this browser&apos;s RepoDB data</p>
              <p className="text-xs text-fg-muted">
                Removes owner keys, pins, recent items, onboarding checklist progress, and your theme preference from this browser. Does not change anything on the server.
              </p>
            </div>
            <Button variant="danger" onClick={() => setConfirmClearBrowser(true)}>
              <Trash2 size={14} aria-hidden="true" />
              Clear browser data
            </Button>
          </div>
          {user && (
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
              <div className="max-w-lg">
                <p className="text-[13px] font-medium text-fg">Delete your account</p>
                <p className="text-xs text-fg-muted">
                  Removes your profile and signs you out everywhere. Your blueprints stay live until they expire, and their owner keys keep working.
                </p>
              </div>
              <Button variant="danger" onClick={() => setConfirmDeleteAccount(true)}>
                Delete account
              </Button>
            </div>
          )}
        </div>
      </div>

      {pendingForget && (
        <Dialog open onClose={() => setPendingForget(null)} title={`Forget key for “${pendingForget.title}”?`}>
          <div className="space-y-4">
            <p className="text-[13px] text-fg-muted">
              This removes the owner key from this browser only. Unless it is saved elsewhere or linked to your account, you will not be able to save revisions or delete this blueprint again.
            </p>
            <div className="flex justify-end gap-2">
              <Button onClick={() => setPendingForget(null)}>Cancel</Button>
              <Button
                variant="danger"
                onClick={() => {
                  local.forget(pendingForget.slug);
                  setPendingForget(null);
                }}
              >
                Forget key
              </Button>
            </div>
          </div>
        </Dialog>
      )}

      <ConfirmDangerDialog
        open={confirmClearBrowser}
        onClose={() => setConfirmClearBrowser(false)}
        title="Clear this browser's RepoDB data?"
        description="This permanently deletes locally saved owner keys, pins, recent items, and preferences in this browser. Back up your keys first if you still need them."
        confirmWord="clear"
        confirmLabel="Clear browser data"
        onConfirm={() => {
          local.clearAll();
          setConfirmClearBrowser(false);
        }}
      />

      {user && (
        <ConfirmDangerDialog
          open={confirmDeleteAccount}
          onClose={() => setConfirmDeleteAccount(false)}
          title="Delete your account?"
          description="Your GitHub profile and all active sessions will be deleted. Blueprints you created remain accessible, and their owner keys still work."
          confirmWord={user.login}
          confirmLabel="Delete account"
          busy={busy}
          onConfirm={handleDeleteAccount}
        />
      )}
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
