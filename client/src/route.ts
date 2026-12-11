import { useMemo, useSyncExternalStore } from 'react';

// The app has two pages, so a router library would be more code than it saves.
// Navigation = history.pushState + a popstate event; useRoute re-renders on either.

export type Route =
  | { page: 'home' }
  | { page: 'blueprint'; slug: string; rev: number | null }
  | { page: 'missing' };

const BLUEPRINT_PATH = /^\/b\/([A-Za-z0-9_-]{21})\/?$/;

export function parseRoute(pathname: string, search: string): Route {
  if (pathname === '/') return { page: 'home' };
  const match = BLUEPRINT_PATH.exec(pathname);
  if (!match?.[1]) return { page: 'missing' };
  const revText = new URLSearchParams(search).get('rev');
  const rev = revText !== null && /^\d{1,3}$/.test(revText) && Number(revText) >= 1 ? Number(revText) : null;
  return { page: 'blueprint', slug: match[1], rev };
}

export function blueprintPath(slug: string, rev?: number): string {
  return rev ? `/b/${slug}?rev=${rev}` : `/b/${slug}`;
}

export function navigate(path: string): void {
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
};
const currentUrl = () => window.location.pathname + window.location.search;

export function useRoute(): Route {
  const url = useSyncExternalStore(subscribe, currentUrl);
  return useMemo(() => {
    const parsed = new URL(url, window.location.origin);
    return parseRoute(parsed.pathname, parsed.search);
  }, [url]);
}
