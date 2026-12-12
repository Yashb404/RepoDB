import { SLUG_PATTERN, type BlueprintSummary, type MyBlueprint } from '@repodb/contract';
import { signInHref } from './auth';
import type { OwnedEntry } from './ownership';
import { PRESETS } from './presets';
import { playgroundPath } from './route';

export type DashboardSort = 'updated' | 'newest' | 'title' | 'expiring';
export type DashboardFilter = 'all' | 'forks' | 'proposals' | 'expiring';
export type DashboardSource = 'account' | 'browser' | 'both';

export interface DashboardItem extends BlueprintSummary {
  source: DashboardSource;
  hasKey: boolean;
}

export interface DashboardStats {
  blueprints: number;
  blueprintsThisWeek: number;
  revisions: number;
  updatedThisWeek: number;
  forks: number;
  openProposals: number;
  expiringThisWeek: number;
}

export const PINS_KEY = 'repodb:pins:v1';
export const HAS_RUN_KEY = 'repodb:has-run:v1';
export const ONBOARDING_DISMISSED_KEY = 'repodb:onboarding-dismissed:v1';

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;

export interface OnboardingStep {
  id: 'run' | 'save' | 'fork' | 'signin';
  label: string;
  done: boolean;
  to: string;
  external?: boolean;
}

export function computeOnboardingSteps(input: {
  hasRun: boolean;
  serverList: readonly BlueprintSummary[] | null;
  localEntries: readonly { slug: string }[];
  authEnabled: boolean;
  signedIn: boolean;
}): OnboardingStep[] {
  const hasSaved = (input.serverList?.length ?? 0) > 0 || input.localEntries.length > 0;
  const hasForked = (input.serverList ?? []).some((b) => b.forkedFrom !== null);
  const steps: OnboardingStep[] = [
    { id: 'run', label: 'Run an example', done: input.hasRun, to: playgroundPath() },
    { id: 'save', label: 'Save a blueprint', done: hasSaved, to: playgroundPath() },
    { id: 'fork', label: 'Fork something', done: hasForked, to: playgroundPath(PRESETS[0]?.id ?? null) },
  ];
  if (input.authEnabled) {
    steps.push({ id: 'signin', label: 'Sign in with GitHub', done: input.signedIn, to: signInHref('/me'), external: true });
  }
  return steps;
}

export function parsePins(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function partitionPinned<T>(items: readonly T[], getSlug: (item: T) => string, pinned?: ReadonlySet<string>): T[] {
  if (!pinned || pinned.size === 0) return [...items];
  const top: T[] = [];
  const rest: T[] = [];
  for (const item of items) {
    if (pinned.has(getSlug(item))) top.push(item);
    else rest.push(item);
  }
  return [...top, ...rest];
}

export function sortBlueprints<T extends BlueprintSummary>(list: readonly T[], sort: DashboardSort, pinned?: ReadonlySet<string>): T[] {
  const out = [...list];
  if (sort === 'updated') {
    out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } else if (sort === 'newest') {
    out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else if (sort === 'title') {
    out.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  } else {
    out.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  }
  return partitionPinned(out, (b) => b.slug, pinned);
}

export function mergeDashboardItems(
  serverList: readonly MyBlueprint[] | null,
  lookupList: readonly BlueprintSummary[],
  localEntries: readonly ({ slug: string } & OwnedEntry)[],
  lookupReady: boolean,
): { items: DashboardItem[]; staleEntries: Array<{ slug: string } & OwnedEntry> } {
  const localSet = new Set(localEntries.map((e) => e.slug));
  const seen = new Set<string>();
  const items: DashboardItem[] = [];

  for (const b of serverList ?? []) {
    const hasKey = localSet.has(b.slug);
    items.push({ ...b, source: hasKey ? 'both' : 'account', hasKey });
    seen.add(b.slug);
  }

  for (const b of lookupList) {
    if (seen.has(b.slug)) continue;
    items.push({ ...b, source: 'browser', hasKey: localSet.has(b.slug) });
    seen.add(b.slug);
  }

  const staleEntries = lookupReady ? localEntries.filter((e) => !seen.has(e.slug)) : [];
  return { items, staleEntries };
}

export function computeDashboardStats(items: readonly DashboardItem[], now = Date.now()): DashboardStats {
  let blueprintsThisWeek = 0;
  let revisions = 0;
  let updatedThisWeek = 0;
  let forks = 0;
  let openProposals = 0;
  let expiringThisWeek = 0;

  for (const item of items) {
    const createdMs = Date.parse(item.createdAt);
    const updatedMs = Date.parse(item.updatedAt);
    const expiresMs = Date.parse(item.expiresAt);
    if (now - createdMs <= WEEK_MS) blueprintsThisWeek++;
    revisions += item.latestRev;
    if (now - updatedMs <= WEEK_MS) updatedThisWeek++;
    forks += item.forkCount;
    openProposals += item.openProposals ?? 0;
    const rem = expiresMs - now;
    if (rem > 0 && rem <= WEEK_MS) expiringThisWeek++;
  }

  return {
    blueprints: items.length,
    blueprintsThisWeek,
    revisions,
    updatedThisWeek,
    forks,
    openProposals,
    expiringThisWeek,
  };
}

export function filterDashboardItems(
  items: readonly DashboardItem[],
  opts: { filter: DashboardFilter; search: string; now?: number },
): DashboardItem[] {
  const now = opts.now ?? Date.now();
  const q = opts.search.trim().toLowerCase();
  return items.filter((item) => {
    if (opts.filter === 'forks' && item.forkedFrom === null) return false;
    if (opts.filter === 'proposals' && (item.openProposals ?? 0) === 0) return false;
    if (opts.filter === 'expiring' && Date.parse(item.expiresAt) - now >= WEEK_MS) return false;
    if (q && !item.title.toLowerCase().includes(q) && !item.slug.toLowerCase().includes(q)) return false;
    return true;
  });
}

const EXPIRY_DATE_FMT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function expiryProgress(
  createdAt: string,
  expiresAt: string,
  now = Date.now(),
): { usedFraction: number; tone: 'neutral' | 'warn' | 'danger'; tooltip: string } {
  const start = Date.parse(createdAt);
  const end = Date.parse(expiresAt);
  const total = Math.max(1, end - start);
  const elapsed = Math.min(total, Math.max(0, now - start));
  const remaining = end - now;
  const tone = remaining < HOUR_MS ? 'danger' : remaining < DAY_MS ? 'warn' : 'neutral';
  return {
    usedFraction: elapsed / total,
    tone,
    tooltip: `Expires ${EXPIRY_DATE_FMT.format(new Date(end))}`,
  };
}

export function parseBlueprintLinkInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (SLUG_PATTERN.test(trimmed)) return trimmed;

  let pathname: string;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  } else {
    pathname = trimmed.split(/[?#]/)[0] ?? '';
  }

  const match = pathname.match(/^\/b\/([A-Za-z0-9_-]{21})(?:\/|$)/);
  if (match?.[1] && SLUG_PATTERN.test(match[1])) return match[1];
  return null;
}
