import type { BlueprintView, Expiry } from '@repodb/contract';
import { Clock, FileDown, GitFork, GitPullRequestArrow, History, Link2, MoreHorizontal } from 'lucide-react';
import { Link } from '../../components/Link';
import { blueprintPath } from '../../core/route';
import { timeUntil } from '../../core/time';
import { Avatar, Badge, Button, Menu, menuItemClasses, selectClasses } from '../../ui';

const FORK_EXPIRY: { value: Expiry; label: string }[] = [
  { value: '1h', label: '1 hour' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
];

type Props = {
  blueprint: BlueprintView;
  signedIn: boolean;
  canPropose: boolean;
  forking: boolean;
  disabled: boolean;
  dirty: boolean;
  expiringSoon: boolean;
  forkExpiry: Expiry;
  onForkExpiry: (expiry: Expiry) => void;
  onFork: () => void;
  onPropose: () => void;
  onLocalLink: () => void;
  onDownloadSql: () => void;
};

/** Owner / title, the facts about this blueprint, and its actions (fork, propose, local link). */
export function BlueprintHeader(props: Props) {
  const { blueprint: bp } = props;
  return (
    <section aria-label="Blueprint" className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-2">
        <div className="flex items-center gap-2 text-[13px] text-fg-muted">
          {bp.author ? (
            <span className="inline-flex items-center gap-1.5 text-fg">
              <Avatar login={bp.author.login} avatarUrl={bp.author.avatarUrl} size={20} />
              <span>@{bp.author.login}</span>
            </span>
          ) : (
            <span>Anonymous</span>
          )}
          <span className="text-fg-subtle">/</span>
          <code className="truncate font-code text-xs text-fg-subtle">{bp.slug}</code>
        </div>
        <h1 className="truncate text-2xl font-semibold tracking-tight text-fg">{bp.title}</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge>
            <History size={12} aria-hidden="true" />
            Rev {bp.rev} of {bp.latestRev}
          </Badge>
          <Badge tone={props.expiringSoon ? 'warn' : 'neutral'}>
            <Clock size={12} aria-hidden="true" />
            expires {timeUntil(bp.expiresAt)}
          </Badge>
          <Badge>
            <GitFork size={12} aria-hidden="true" />
            {bp.forkCount} fork{bp.forkCount === 1 ? '' : 's'}
          </Badge>
          {bp.forkedFrom && (
            <Link
              to={blueprintPath(bp.forkedFrom.slug, bp.forkedFrom.rev)}
              className="text-fg-muted underline decoration-dotted underline-offset-4 hover:text-fg"
            >
              forked from {bp.forkedFrom.slug.slice(0, 8)}…@{bp.forkedFrom.rev}
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Menu
          trigger={<MoreHorizontal size={15} />}
          triggerAriaLabel="Blueprint actions"
          triggerClassName="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
        >
          {(close) => (
            <button
              type="button"
              role="menuitem"
              className={menuItemClasses}
              onClick={() => {
                props.onDownloadSql();
                close();
              }}
            >
              <FileDown size={14} aria-hidden="true" />
              Download .sql
            </button>
          )}
        </Menu>
        <Button variant="ghost" onClick={props.onLocalLink}>
          <Link2 size={14} aria-hidden="true" />
          Copy local-only link
        </Button>
        {props.canPropose && (
          <Button variant="secondary" onClick={props.onPropose}>
            <GitPullRequestArrow size={14} aria-hidden="true" />
            Propose changes to parent
          </Button>
        )}
        <div className="flex items-center">
          {props.signedIn && (
            <select
              aria-label="Fork expiry"
              value={props.forkExpiry}
              onChange={(e) => props.onForkExpiry(e.target.value as Expiry)}
              className={`${selectClasses} rounded-r-none border-r-0`}
            >
              {FORK_EXPIRY.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="primary"
            disabled={props.disabled}
            onClick={props.onFork}
            className={props.signedIn ? 'rounded-l-none' : ''}
          >
            <GitFork size={14} aria-hidden="true" />
            {props.forking ? 'Forking…' : props.dirty ? 'Fork with my edits' : 'Fork'}
          </Button>
        </div>
      </div>
    </section>
  );
}
