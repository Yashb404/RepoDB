import { signInHref, signOut, useAuth } from '../core/auth';
import { navigate } from '../core/route';
import type { EngineStatus } from '../core/runner/engine';
import { Avatar, Menu } from '../ui';
import { Link } from './Link';

export function Header({
  status,
  showEngine,
  currentPath,
}: {
  status: EngineStatus | null;
  showEngine: boolean;
  currentPath: string;
}) {
  const { enabled, user } = useAuth();

  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-3">
      <div className="flex items-center gap-6">
        <Link to="/" className="font-display text-3xl leading-none tracking-tight text-chalk italic">
          Repo<span className="text-signal not-italic">DB</span>
        </Link>
        <nav aria-label="Main navigation" className="flex items-center gap-4 text-xs">
          <Link to="/new" className="text-chalk-dim transition-colors hover:text-chalk">
            Playground
          </Link>
          <Link to="/me" className="text-chalk-dim transition-colors hover:text-chalk">
            Dashboard
          </Link>
        </nav>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {showEngine && status && (
          <div aria-label="Where your SQL runs" className="rounded-sm border border-rule bg-ink-900/80 px-2.5 py-1 text-[11px]">
            <EngineBadge status={status} />
          </div>
        )}

        {enabled && !user && (
          <a
            href={signInHref(currentPath)}
            className="rounded-sm border border-rule bg-ink-850 px-3 py-1.5 text-xs text-chalk transition-colors hover:border-chalk-dim"
          >
            Sign in with GitHub
          </a>
        )}

        {enabled && user && (
          <Menu
            trigger={
              <>
                <Avatar login={user.login} avatarUrl={user.avatarUrl} size={18} />
                <span>@{user.login}</span>
              </>
            }
          >
            {(close) => (
              <>
                <Link
                  to="/me"
                  role="menuitem"
                  onClick={close}
                  className="block px-3 py-1.5 text-xs text-chalk-dim hover:bg-ink-850 hover:text-chalk"
                >
                  Dashboard
                </Link>
                <Link
                  to="/settings"
                  role="menuitem"
                  onClick={close}
                  className="block px-3 py-1.5 text-xs text-chalk-dim hover:bg-ink-850 hover:text-chalk"
                >
                  Settings
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    void signOut().then(() => navigate(currentPath));
                  }}
                  className="block w-full cursor-pointer px-3 py-1.5 text-left text-xs text-chalk-dim hover:bg-ink-850 hover:text-chalk"
                >
                  Sign out
                </button>
              </>
            )}
          </Menu>
        )}
      </div>
    </header>
  );
}

function EngineBadge({ status }: { status: EngineStatus }) {
  if (status.state === 'failed') {
    return (
      <span className="text-fault" title={status.message}>
        ● failed to start
      </span>
    );
  }
  if (status.state === 'booting') {
    return (
      <span className="text-chalk-dim">
        <span className="pulse-dot text-signal-soft">●</span> starting Postgres…
      </span>
    );
  }
  return (
    <span className="text-chalk">
      <span className="text-ok">●</span> Postgres {status.version}
    </span>
  );
}
