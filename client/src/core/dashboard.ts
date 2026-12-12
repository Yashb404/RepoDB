import type { MyBlueprint } from '@repodb/contract';
import { signInHref } from './auth';
import { PRESETS } from './presets';
import { playgroundPath } from './route';

export type DashboardSort = 'updated' | 'newest' | 'expiring';

export const PINS_KEY = 'repodb:pins:v1';
export const HAS_RUN_KEY = 'repodb:has-run:v1';
export const ONBOARDING_DISMISSED_KEY = 'repodb:onboarding-dismissed:v1';

export interface OnboardingStep {
  id: 'run' | 'save' | 'fork' | 'signin';
  label: string;
  done: boolean;
  to: string;
  external?: boolean;
}

export function computeOnboardingSteps(input: {
  hasRun: boolean;
  serverList: readonly MyBlueprint[] | null;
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

export function sortBlueprints(list: readonly MyBlueprint[], sort: DashboardSort, pinned?: ReadonlySet<string>): MyBlueprint[] {
  const out = [...list];
  if (sort === 'updated') {
    out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } else if (sort === 'newest') {
    out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else {
    out.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  }
  return partitionPinned(out, (b) => b.slug, pinned);
}
