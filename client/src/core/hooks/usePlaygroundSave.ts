import type { Created, Expiry } from '@repodb/contract';
import { useState } from 'react';
import { saveNewBlueprint } from '../actions';
import { api, ApiError } from '../api';
import type { RunInput } from '../runner/types';

export function usePlaygroundSave() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const clearError = () => setError(null);

  const save = async (input: RunInput, title: string, expiry: Expiry): Promise<Created | null> => {
    setSaving(true);
    setError(null);
    try {
      return await saveNewBlueprint({ api }, input, title, expiry);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
      setSaving(false);
      return null;
    }
  };

  return { saving, error, clearError, save };
}
