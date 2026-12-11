import { AUTH_ERROR_CODES, type AuthErrorCode } from '@repodb/contract';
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

const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  denied: 'Sign-in was cancelled.',
  state: 'Sign-in failed, please try again.',
  github: 'Sign-in failed, please try again.',
};

export function parseAuthError(search: string): string | null {
  const code = new URLSearchParams(search).get('auth_error');
  if (code && (AUTH_ERROR_CODES as readonly string[]).includes(code)) {
    return AUTH_ERROR_MESSAGES[code as AuthErrorCode];
  }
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

export function unlinkedSlugs(localSlugs: string[], serverSlugs: readonly string[] | Set<string>): string[] {
  const linked = serverSlugs instanceof Set ? serverSlugs : new Set(serverSlugs);
  return localSlugs.filter((s) => !linked.has(s));
}

export function shouldShowLinkBanner(user: AuthUser | null, slugs: string[], dismissedKey: string | null): boolean {
  if (!user || slugs.length === 0) return false;
  return dismissedKey !== linkSetKey(slugs);
}

export function isBlueprintOwner(localToken: string | null, ownedByYou: boolean): boolean {
  return localToken !== null || ownedByYou;
}
