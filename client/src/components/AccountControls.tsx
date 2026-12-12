import { LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { signInHref, signOut, type AuthState } from '../core/auth';
import { accountPath, dashboardPath, navigate } from '../core/route';
import { Avatar, buttonClasses, GitHubMark, Menu, menuItemClasses } from '../ui';
import { Link } from './Link';

type AuthUser = NonNullable<AuthState['user']>;

export function SignInLink({ returnTo, compact = false }: { returnTo: string; compact?: boolean }) {
  return (
    <a
      href={signInHref(returnTo)}
      title={compact ? 'Sign in with GitHub' : undefined}
      className={compact ? 'inline-flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg' : `${buttonClasses('secondary', 'md')} gap-2`}
    >
      <GitHubMark size={15} />
      <span className={compact ? 'sr-only' : ''}>Sign in with GitHub</span>
    </a>
  );
}

/** The signed-in user's menu. Its button is named "@login" (tests and screen readers rely on it). */
export function UserMenu({
  user,
  returnTo,
  placement = 'below',
  align = 'right',
  variant = 'chip',
}: {
  user: AuthUser;
  returnTo: string;
  placement?: 'below' | 'above';
  align?: 'left' | 'right';
  variant?: 'chip' | 'row' | 'icon';
}) {
  const triggerClassName = {
    chip: 'flex h-8 cursor-pointer items-center gap-2 rounded-full border border-border bg-surface pr-3 pl-1 text-[13px] text-fg hover:bg-surface-2',
    row: 'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] text-fg hover:bg-surface-2',
    icon: 'flex size-8 cursor-pointer items-center justify-center rounded-md hover:bg-surface-2',
  }[variant];

  return (
    <Menu placement={placement} align={align} triggerClassName={triggerClassName} trigger={
      <>
        <Avatar login={user.login} avatarUrl={user.avatarUrl} size={variant === 'row' ? 24 : 22} />
        <span className={variant === 'icon' ? 'sr-only' : 'truncate'}>@{user.login}</span>
      </>
    }>
      {(close) => (
        <>
          <Link to={dashboardPath} role="menuitem" onClick={close} className={menuItemClasses}>
            <LayoutDashboard size={15} aria-hidden="true" /> Dashboard
          </Link>
          <Link to={accountPath} role="menuitem" onClick={close} className={menuItemClasses}>
            <UserRound size={15} aria-hidden="true" /> Account
          </Link>
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              void signOut().then(() => navigate(returnTo));
            }}
            className={menuItemClasses}
          >
            <LogOut size={15} aria-hidden="true" /> Sign out
          </button>
        </>
      )}
    </Menu>
  );
}
