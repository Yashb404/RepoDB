import { useSyncExternalStore } from 'react';
import { api, type AuthUser } from './api';

export interface AuthState {
  loading: boolean;
  enabled: boolean;
  user: AuthUser | null;
}

const LINK_DISMISSED_KEY = 'repodb:link-dismissed:v1';

let state: AuthState = { loading: true, enabled: false, user: null };
let started = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export async function refreshAuth(): Promise<void> {
  try {
    const me = await api.me();
    state = { loading: false, enabled: me.enabled, user: me.user };
  } catch {
    state = { loading: false, enabled: false, user: null };
  }
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void refreshAuth();
  }
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AuthState {
  return state;
}

export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function signInHref(returnTo: string): string {
  return `/api/auth/github/start?returnTo=${encodeURIComponent(returnTo)}`;
}

export async function signOut(): Promise<void> {
  await api.logout();
  await refreshAuth();
}

export function parseAuthError(search: string): string | null {
  const code = new URLSearchParams(search).get('auth_error');
  if (code === 'denied') return 'Sign-in was cancelled.';
  if (code === 'state' || code === 'github') return 'Sign-in failed, please try again.';
  return null;
}

export function linkSetKey(slugs: string[]): string {
  return [...slugs].sort().join(',');
}

export function readDismissedLinkSet(): string | null {
  try {
    return window.localStorage.getItem(LINK_DISMISSED_KEY);
  } catch {
    return null;
  }
}

export function dismissLinkBanner(slugs: string[]): void {
  try {
    window.localStorage.setItem(LINK_DISMISSED_KEY, linkSetKey(slugs));
  } catch {
    // ignore storage errors
  }
}

/** Local slugs that the account does not own yet: the only ones worth nudging about. */
export function unlinkedSlugs(localSlugs: string[], accountSlugs: string[]): string[] {
  const linked = new Set(accountSlugs);
  return localSlugs.filter((slug) => !linked.has(slug));
}

export function shouldShowLinkBanner(user: AuthUser | null, unlinkedSlugs: string[], dismissedKey: string | null): boolean {
  if (!user || unlinkedSlugs.length === 0) return false;
  return dismissedKey !== linkSetKey(unlinkedSlugs);
}

export function isBlueprintOwner(localToken: string | null, ownedByYou: boolean): boolean {
  return localToken !== null || ownedByYou;
}
