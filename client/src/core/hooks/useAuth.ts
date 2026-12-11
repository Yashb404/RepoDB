import { useEffect, useState } from 'react';
import { api } from '../api';
import {
  dismissLinkBanner,
  linkSetKey,
  readDismissedLinkSet,
  shouldShowLinkBanner,
  unlinkedSlugs,
  useAuth,
} from '../auth';
import { listOwned } from '../ownership';

export { useAuth };

export function useLinkNotice() {
  const { user } = useAuth();
  const [dismissedKey, setDismissedKey] = useState<string | null>(() => readDismissedLinkSet());
  const [accountSlugs, setAccountSlugs] = useState<string[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let live = true;
    api
      .myBlueprints()
      .then((list) => {
        if (live) setAccountSlugs(list.map((b) => b.slug));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user]);

  const localSlugs = listOwned().map((e) => e.slug);
  const pendingSlugs = user && accountSlugs ? unlinkedSlugs(localSlugs, accountSlugs) : [];
  const show = shouldShowLinkBanner(user, pendingSlugs, dismissedKey);

  const dismiss = () => {
    dismissLinkBanner(pendingSlugs);
    setDismissedKey(linkSetKey(pendingSlugs));
  };

  return { show, pendingCount: pendingSlugs.length, dismiss };
}
