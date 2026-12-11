import { useEffect, useState } from 'react';
import { deleteAccount as deleteAccountAction, signOut as signOutAction } from '../actions';
import { api, ApiError } from '../api';
import { refreshAuth, useAuth } from '../auth';

export function useAccount() {
  const { enabled, loading, user } = useAuth();
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!user) return;
    api
      .myBlueprints()
      .then((list) => setCount(list.length))
      .catch(() => {});
  }, [user]);

  const signOut = async () => {
    await signOutAction({ api });
    await refreshAuth();
  };

  const deleteAccount = async (): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await deleteAccountAction({ api });
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
      setBusy(false);
      return false;
    }
  };

  return { enabled, loading, user, count, busy, error, signOut, deleteAccount, refreshAuth };
}
