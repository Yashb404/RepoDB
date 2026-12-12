import type { Expiry } from '@repodb/contract';
import { useEffect, useMemo, useState } from 'react';
import { Link } from '../components/Link';
import { LocalLinkDialog } from '../components/LocalLinkDialog';
import { SaveDialog } from '../components/SaveDialog';
import { Workbench } from '../components/workbench/Workbench';
import type { Flash } from '../core/flash';
import { usePlaygroundSave } from '../core/hooks';
import { decodeLocalLink } from '../core/localLink';
import { blueprintPath, navigate, playgroundPath } from '../core/route';
import type { RunInput } from '../core/runner/types';
import type { EngineApi } from '../core/runner/useEngine';
import { scanInput, type FieldFinding } from '../core/secrets';
import { Button, buttonClasses, EmptyState } from '../ui';

type DecodeState =
  | { hash: string; status: 'error'; reason: 'invalid' | 'too-large' | 'unsupported-version' }
  | { hash: string; status: 'ready'; title: string; warnings: FieldFinding[] };

type Props = {
  engine: EngineApi;
  onFlash: (flash: Flash | null) => void;
};

export function LocalPage({ engine, onFlash }: Props) {
  const [hash, setHash] = useState(() => window.location.hash.slice(1));
  const [decodeState, setDecodeState] = useState<DecodeState | null>(null);
  const [input, setInput] = useState<RunInput>({ schemaSql: '', seedSql: '', querySql: '' });
  const [saveOpen, setSaveOpen] = useState(false);
  const [localLinkOpen, setLocalLinkOpen] = useState(false);
  const { saving, error: saveError, clearError, save } = usePlaygroundSave();

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash.slice(1));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    decodeLocalLink(hash).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setDecodeState({ hash, status: 'error', reason: res.reason });
        return;
      }
      setInput(res.input);
      setDecodeState({ hash, status: 'ready', title: res.title, warnings: res.warnings });
    });
    return () => {
      cancelled = true;
    };
  }, [hash]);

  const findings = useMemo(() => (saveOpen ? scanInput(input) : []), [saveOpen, input]);

  if (!decodeState || decodeState.hash !== hash) {
    return <p className="label px-1 py-6">Decoding local-only link…</p>;
  }

  if (decodeState.status === 'error') {
    const copy =
      decodeState.reason === 'too-large'
        ? {
            title: 'Local-only link is too large',
            description: 'The decompressed SQL exceeds the 128 KB safety limit.',
          }
        : decodeState.reason === 'unsupported-version'
          ? {
              title: 'Unsupported link version',
              description: 'This local-only link uses a format version this app does not support.',
            }
          : {
              title: 'Invalid local-only link',
              description: 'This link could not be decoded. It may be malformed or truncated.',
            };

    return (
      <EmptyState
        title={copy.title}
        description={copy.description}
        action={
          <Link to={playgroundPath()} className={buttonClasses('primary')}>
            Open playground
          </Link>
        }
      />
    );
  }

  const edit = (field: keyof RunInput, value: string) => setInput((prev) => ({ ...prev, [field]: value }));

  const handleSave = async (choice: { title: string; expiry: Expiry }) => {
    const created = await save(input, choice.title, choice.expiry);
    if (!created) return;
    onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'saved' });
    navigate(blueprintPath(created.slug));
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div role="status" className="rounded-lg border border-brand/40 bg-brand/10 px-3.5 py-2.5 text-[13px] text-fg">
        Opened from a local-only link. Nothing about it is stored on a server. Review the SQL before running it.
      </div>

      {decodeState.warnings.length > 0 && (
        <div className="space-y-1 rounded-lg border border-warn/40 bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn">
          <p className="font-semibold">Potential secrets detected in this SQL:</p>
          <ul className="list-disc pl-5">
            {decodeState.warnings.map((w, i) => (
              <li key={`${w.field}:${w.line}:${i}`}>
                {w.field} line {w.line}: {w.rule} ({w.severity})
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-fg">{decodeState.title || 'Untitled'}</h1>
          <p className="mt-0.5 text-[13px] text-fg-muted">Local-only link: the SQL lives in the link itself.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setLocalLinkOpen(true)}>
            Copy local-only link
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              clearError();
              setSaveOpen(true);
            }}
          >
            Save to server
          </Button>
        </div>
      </div>

      <Workbench input={input} onEdit={edit} engine={engine} />

      <LocalLinkDialog
        open={localLinkOpen}
        onClose={() => setLocalLinkOpen(false)}
        input={input}
        title={decodeState.title || 'Untitled'}
      />

      {saveOpen && (
        <SaveDialog
          open
          defaultTitle={decodeState.title || 'Untitled'}
          findings={findings}
          busy={saving}
          error={saveError}
          onCancel={() => setSaveOpen(false)}
          onSave={(choice) => void handleSave(choice)}
        />
      )}
    </div>
  );
}
