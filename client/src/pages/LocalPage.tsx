import type { Expiry } from '@repodb/contract';
import { useEffect, useMemo, useState } from 'react';
import { Link } from '../components/Link';
import { LocalLinkDialog } from '../components/LocalLinkDialog';
import { SaveDialog } from '../components/SaveDialog';
import { Workspace } from '../components/Workspace';
import type { Flash } from '../core/flash';
import { usePlaygroundSave } from '../core/hooks';
import { decodeLocalLink } from '../core/localLink';
import { blueprintPath, navigate, playgroundPath } from '../core/route';
import type { RunInput } from '../core/runner/types';
import type { EngineApi } from '../core/runner/useEngine';
import { scanInput, type FieldFinding } from '../core/secrets';
import { Button, Card, EmptyState } from '../ui';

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
          <Link to={playgroundPath()}>
            <Button variant="primary">Open playground</Button>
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
    <>
      <Card role="status" className="border-signal/40 bg-signal/10 py-3 text-xs text-chalk">
        Opened from a local-only link. Nothing about it is stored on a server. Review the SQL before running it.
      </Card>

      {decodeState.warnings.length > 0 && (
        <Card className="space-y-1 border-warn/40 bg-warn/10 py-3 text-xs text-warn">
          <p className="font-semibold">Potential secrets detected in this SQL:</p>
          <ul className="list-disc pl-5">
            {decodeState.warnings.map((w, i) => (
              <li key={`${w.field}:${w.line}:${i}`}>
                {w.field} line {w.line}: {w.rule} ({w.severity})
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-semibold text-chalk">{decodeState.title || 'Untitled'}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setLocalLinkOpen(true)}>
            Copy local-only link
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              clearError();
              setSaveOpen(true);
            }}
          >
            Save to server
          </Button>
        </div>
      </div>

      <Workspace input={input} onEdit={edit} engine={engine} />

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
    </>
  );
}
