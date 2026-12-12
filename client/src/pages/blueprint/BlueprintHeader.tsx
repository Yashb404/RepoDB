import type { BlueprintView, Expiry } from '@repodb/contract';
import { Check, ChevronDown, Clock, FileDown, GitFork, GitPullRequestArrow, History, Link2, MoreHorizontal } from 'lucide-react';
import { Link } from '../../components/Link';
import { blueprintPath } from '../../core/route';
import { timeUntil } from '../../core/time';
import { Avatar, Badge, Button, Menu, menuItemClasses } from '../../ui';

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

/** Two-row GitHub-style header: Row 1 has breadcrumb + joined [Fork | count], Row 2 has meta + secondary actions. */
export function BlueprintHeader(props: Props) {
  const { blueprint: bp } = props;
  return (
    <section aria-label="Blueprint" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-fg-muted">
          {bp.author ? (
            <span className="inline-flex items-center gap-1.5 text-fg">
              <Avatar login={bp.author.login} avatarUrl={bp.author.avatarUrl} size={20} />
              <span>@{bp.author.login}</span>
            </span>
          ) : (
            <span>Anonymous</span>
          )}
          <span className="text-fg-subtle" aria-hidden="true">/</span>
          <h1 className="truncate text-xl font-semibold tracking-tight text-fg sm:text-2xl">{bp.title}</h1>
          <code className="hidden font-code text-xs text-fg-subtle sm:inline">{bp.slug}</code>
        </div>

        <div className="inline-flex shrink-0 items-center">
          <Button
            variant="primary"
            disabled={props.disabled}
            onClick={props.onFork}
            className="rounded-r-none"
          >
            <GitFork size={14} aria-hidden="true" />
            {props.forking ? 'Forking…' : props.dirty ? 'Fork with my edits' : 'Fork'}
          </Button>
          <span
            aria-label={`${bp.forkCount} forks`}
            className={`inline-flex h-8 items-center border border-l-0 border-border bg-surface px-2.5 text-xs font-medium text-fg tabular-nums ${
              props.signedIn ? '' : 'rounded-r-md'
            }`}
          >
            {bp.forkCount}
          </span>
          {props.signedIn && (
            <Menu
              trigger={<ChevronDown size={14} />}
              triggerAriaLabel="Choose fork expiry"
              triggerClassName="flex h-8 w-7 cursor-pointer items-center justify-center rounded-r-md border border-l-0 border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
            >
              {(close) => (
                <>
                  <p className="px-2.5 py-1 text-[11px] font-medium text-fg-subtle">Fork expiry</p>
                  {FORK_EXPIRY.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      role="menuitem"
                      className={menuItemClasses}
                      onClick={() => {
                        props.onForkExpiry(o.value);
                        close();
                      }}
                    >
                      <Check size={13} aria-hidden="true" className={props.forkExpiry === o.value ? 'text-brand' : 'opacity-0'} />
                      {o.label}
                    </button>
                  ))}
                </>
              )}
            </Menu>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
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

        <div className="flex flex-wrap items-center gap-2">
          {props.canPropose && (
            <Button variant="secondary" size="sm" onClick={props.onPropose}>
              <GitPullRequestArrow size={14} aria-hidden="true" />
              Propose changes to parent
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={props.onLocalLink}>
            <Link2 size={14} aria-hidden="true" />
            Copy local-only link
          </Button>
          <Menu
            trigger={<MoreHorizontal size={15} />}
            triggerAriaLabel="Blueprint actions"
            triggerClassName="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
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
        </div>
      </div>
    </section>
  );
}
