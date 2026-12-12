import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import type { Route } from '../route';

export function useOpenProposalCount(route: Route): number {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    let live = true;
    api.myBlueprints().then(
      (list) => {
        if (live) setCount(list.reduce((n, b) => n + b.openProposals, 0));
      },
      () => {
        // Ignore background badge refresh errors
      },
    );
    return () => {
      live = false;
    };
  }, [user, route]);

  return user ? count : 0;
}
