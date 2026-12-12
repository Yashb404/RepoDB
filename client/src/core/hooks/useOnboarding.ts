import type { BlueprintSummary } from '@repodb/contract';
import { useMemo } from 'react';
import { useAuth } from '../auth';
import { computeOnboardingSteps, HAS_RUN_KEY, ONBOARDING_DISMISSED_KEY } from '../dashboard';
import { usePersistentFlag } from './usePersistentFlag';

export function useOnboarding(input: { serverList: readonly BlueprintSummary[] | null; localEntries: readonly { slug: string }[] }) {
  const { enabled, loading, user } = useAuth();
  const [hasRun] = usePersistentFlag(HAS_RUN_KEY, false);
  const [dismissed, setDismissed] = usePersistentFlag(ONBOARDING_DISMISSED_KEY, false);

  const steps = useMemo(
    () =>
      computeOnboardingSteps({
        hasRun,
        serverList: input.serverList,
        localEntries: input.localEntries,
        authEnabled: enabled,
        signedIn: Boolean(user),
      }),
    [hasRun, input.serverList, input.localEntries, enabled, user],
  );

  const doneCount = steps.filter((s) => s.done).length;
  const totalCount = steps.length;
  const waiting = loading || (Boolean(user) && input.serverList === null);
  const visible = !waiting && !dismissed && doneCount < totalCount;

  return {
    visible,
    steps,
    doneCount,
    totalCount,
    dismiss: () => setDismissed(true),
  };
}
