import { useEffect, useState } from 'react';
import { ApiError } from '../core/errors';
import { encodeLocalLink } from '../core/localLink';
import { localPath } from '../core/route';
import type { RunInput } from '../core/runner/types';
import { toast } from '../core/toast';
import { Button, CopyField, Dialog } from '../ui';
import { ErrorBanner } from './ErrorBanner';

type Props = {
  open: boolean;
  onClose: () => void;
  input: RunInput;
  title: string;
};

export function LocalLinkDialog({ open, onClose, input, title }: Props) {
  const requestKey = open ? `${title}\0${input.schemaSql}\0${input.seedSql}\0${input.querySql}` : '';
  const [result, setResult] = useState<{ key: string; url: string | null; error: ApiError | null } | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    encodeLocalLink(input, title)
      .then((fragment) => {
        if (cancelled) return;
        setResult({ key: requestKey, url: `${window.location.origin}${localPath}#${fragment}`, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setResult({
          key: requestKey,
          url: null,
          error:
            err instanceof ApiError
              ? err
              : new ApiError('ENCODE_FAILED', 400, err instanceof Error ? err.message : 'Could not encode local-only link'),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [open, input, title, requestKey]);

  const active = result?.key === requestKey ? result : null;
  const url = active?.url ?? null;
  const error = active?.error ?? null;

  return (
    <Dialog open={open} onClose={onClose} title="Local-only link">
      <div className="space-y-4">
        <p className="text-xs text-fg-muted">
          The SQL is compressed into the <code className="font-code text-fg">#fragment</code> of this URL. Browsers never send the
          fragment to any server.
        </p>

        {error && <ErrorBanner error={error} />}

        {url && (
          <>
            <CopyField label="Local-only URL" value={url} onCopy={() => toast('Link copied', { tone: 'ok' })} />
            {url.length > 8000 && (
              <p className="rounded-sm border border-warn/40 bg-warn/10 px-3 py-2 text-xs text-warn">
                This link is long; some chat apps cut long links. Consider saving to the server instead.
              </p>
            )}
          </>
        )}

        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
