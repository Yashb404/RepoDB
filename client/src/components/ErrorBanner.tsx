import type { FieldWarning } from '@repodb/contract';
import type { ApiError } from '../core/errors';
import { FindingList } from './Findings';

// Shows an API error in plain words, with the extra detail some codes carry.
export function ErrorBanner({ error }: { error: ApiError }) {
  const findings = error.code === 'SECRET_DETECTED' && Array.isArray(error.details) ? (error.details as FieldWarning[]) : [];
  const retry = error.code === 'RATE_LIMITED' ? (error.details as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds : undefined;
  return (
    <div role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-2.5 text-[13px]">
      <p className="text-fg">
        {error.message}
        {retry ? ` Try again in ${retry} s.` : ''}
      </p>
      <FindingList findings={findings} tone="fault" />
    </div>
  );
}
