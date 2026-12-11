import {
  accountPath,
  blueprintPath as contractBlueprintPath,
  dashboardPath,
  landingPath,
  playgroundPath,
  type BlueprintTab,
} from '@repodb/contract';
import { useMemo, useSyncExternalStore } from 'react';

export { accountPath, dashboardPath, landingPath, playgroundPath, type BlueprintTab };

export type Route =
  | { page: 'landing' }
  | { page: 'playground'; preset: string | null }
  | { page: 'blueprint'; slug: string; tab: BlueprintTab; rev: number | null; base?: number | null; head?: number | null }
  | { page: 'dashboard' }
  | { page: 'account' }
  | { page: 'missing' };

type RouteMatcher = {
  pattern: RegExp;
  build: (match: RegExpExecArray, params: URLSearchParams) => Route;
};

function parsePosInt(params: URLSearchParams, name: string): number | null {
  const text = params.get(name);
  return text !== null && /^\d{1,3}$/.test(text) && Number(text) >= 1 ? Number(text) : null;
}

const ROUTES: RouteMatcher[] = [
  { pattern: /^\/$/, build: () => ({ page: 'landing' }) },
  { pattern: /^\/new\/?$/, build: (_m, params) => ({ page: 'playground', preset: params.get('preset') }) },
  { pattern: /^\/me\/?$/, build: () => ({ page: 'dashboard' }) },
  { pattern: /^\/settings\/?$/, build: () => ({ page: 'account' }) },
  {
    pattern: /^\/b\/([A-Za-z0-9_-]{21})\/compare\/?$/,
    build: (match, params) => ({
      page: 'blueprint',
      slug: match[1]!,
      tab: 'compare',
      rev: null,
      base: parsePosInt(params, 'base'),
      head: parsePosInt(params, 'head'),
    }),
  },
  {
    pattern: /^\/b\/([A-Za-z0-9_-]{21})(?:\/(history|settings))?\/?$/,
    build: (match, params) => ({
      page: 'blueprint',
      slug: match[1]!,
      tab: (match[2] as BlueprintTab | undefined) ?? 'sql',
      rev: parsePosInt(params, 'rev'),
    }),
  },
];

export function parseRoute(pathname: string, search: string): Route {
  const params = new URLSearchParams(search);
  for (const { pattern, build } of ROUTES) {
    const match = pattern.exec(pathname);
    if (match) return build(match, params);
  }
  return { page: 'missing' };
}

export function blueprintPath(
  slug: string,
  rev?: number | null,
  tab: BlueprintTab = 'sql',
  compare?: { base?: number | null; head?: number | null },
): string {
  return contractBlueprintPath(slug, { rev, tab, ...compare });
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
