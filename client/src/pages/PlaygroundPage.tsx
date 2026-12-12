import type { Expiry } from '@repodb/contract';
import { FileDown, FileUp, Link2, MoreHorizontal, Share2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FindingList } from '../components/Findings';
import { LocalLinkDialog } from '../components/LocalLinkDialog';
import { Notice } from '../components/Notice';
import { SaveDialog } from '../components/SaveDialog';
import { ExampleChips, ExampleList } from '../components/workbench/ExampleList';
import { Workbench } from '../components/workbench/Workbench';
import type { Flash } from '../core/flash';
import { usePlaygroundSave } from '../core/hooks';
import { pickInput, sameInput } from '../core/input';
import { PRESETS, type Preset } from '../core/presets';
import { blueprintPath, navigate } from '../core/route';
import type { RunInput } from '../core/runner/types';
import type { EngineApi } from '../core/runner/useEngine';
import { scanInput, type FieldFinding } from '../core/secrets';
import { consumePendingSqlImport, downloadSqlFile, fromSqlFile } from '../core/sqlFile';
import { Button, Dialog, Menu, menuItemClasses } from '../ui';

type Replaced = { input: RunInput; presetId: string | null; byTitle: string };

type Props = {
  preset: string | null;
  engine: EngineApi;
  flash: Flash | null;
  onFlash: (flash: Flash | null) => void;
};

export function PlaygroundPage({ preset: initialPresetId, engine, flash, onFlash }: Props) {
  const initialPreset = PRESETS.find((p) => p.id === initialPresetId) ?? (PRESETS[0] as Preset);
  const [stagedImport] = useState(() => consumePendingSqlImport());
  const [input, setInput] = useState<RunInput>(() => (stagedImport ? stagedImport.input : pickInput(initialPreset)));
  const [presetId, setPresetId] = useState<string | null>(() => (stagedImport ? null : initialPreset.id));
  const [replaced, setReplaced] = useState<Replaced | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [localLinkOpen, setLocalLinkOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<{ message: string; findings?: FieldFinding[] } | null>(() =>
    stagedImport && (stagedImport.note || stagedImport.findings.length > 0)
      ? {
          message: stagedImport.note ?? 'Potential secrets detected in the imported file.',
          findings: stagedImport.findings,
        }
      : null,
  );
  const [pendingImport, setPendingImport] = useState<{ input: RunInput; note?: string; findings: FieldFinding[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { saving, error: saveError, clearError, save } = usePlaygroundSave();

  const loaded = PRESETS.find((p) => p.id === presetId);
  const baseline = useMemo(() => (loaded ? pickInput(loaded) : null), [loaded]);
  const edited = !baseline || !sameInput(input, baseline);
  const findings = useMemo(() => (saveOpen ? scanInput(input) : []), [saveOpen, input]);
  const title = !edited && loaded ? loaded.title : 'Untitled';

  const edit = (field: keyof RunInput, value: string) => setInput((prev) => ({ ...prev, [field]: value }));

  const pickPreset = (preset: Preset) => {
    setReplaced(edited ? { input, presetId, byTitle: preset.title } : null);
    setInput(pickInput(preset));
    setPresetId(preset.id);
  };
  const undoReplace = () => {
    if (!replaced) return;
    setInput(replaced.input);
    setPresetId(replaced.presetId);
    setReplaced(null);
  };

  const applyImport = (next: { input: RunInput; note?: string; findings: FieldFinding[] }) => {
    setInput(next.input);
    setPresetId(null);
    setReplaced(null);
    setPendingImport(null);
    if (next.note || next.findings.length > 0) {
      setImportNotice({
        message: next.note ?? 'Potential secrets detected in the imported file.',
        findings: next.findings,
      });
    } else {
      setImportNotice(null);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = fromSqlFile(text);
    if (!parsed.ok) {
      setImportNotice({ message: parsed.message });
      return;
    }
    if (edited) {
      setPendingImport({ input: parsed.input, note: parsed.note, findings: parsed.findings });
    } else {
      applyImport(parsed);
    }
  };

  const handleSave = async (choice: { title: string; expiry: Expiry }) => {
    const created = await save(input, choice.title, choice.expiry);
    if (!created) return;
    onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'saved' });
    navigate(blueprintPath(created.slug));
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      {flash?.kind === 'deleted' && (
        <Notice actionLabel="OK" onAction={() => onFlash(null)} onDismiss={() => onFlash(null)}>
          Deleted <em>{flash.title}</em> and all its revisions. Its link now shows “not found”.
        </Notice>
      )}
      {replaced && (
        <Notice actionLabel="Undo" onAction={undoReplace} onDismiss={() => setReplaced(null)}>
          Loaded <em>{replaced.byTitle}</em> in place of your edited SQL.
        </Notice>
      )}
      {importNotice && (
        <Notice actionLabel="Dismiss" onAction={() => setImportNotice(null)} onDismiss={() => setImportNotice(null)}>
          <span>{importNotice.message}</span>
          {importNotice.findings && importNotice.findings.length > 0 && (
            <FindingList
              findings={importNotice.findings}
              tone={importNotice.findings.some((f) => f.severity === 'BLOCK') ? 'fault' : 'warn'}
            />
          )}
        </Notice>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".sql,text/plain"
        aria-label="Import .sql file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void handleFileChange(f);
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
          <p className="mt-0.5 text-[13px] text-fg-muted">Scratch workspace. Runs in this tab; nothing is uploaded until you save.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Menu
            trigger={<MoreHorizontal size={15} />}
            triggerAriaLabel="SQL file actions"
            triggerClassName="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
          >
            {(close) => (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className={menuItemClasses}
                  onClick={() => {
                    downloadSqlFile(input, title);
                    close();
                  }}
                >
                  <FileDown size={14} aria-hidden="true" />
                  Download .sql
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={menuItemClasses}
                  onClick={() => {
                    fileRef.current?.click();
                    close();
                  }}
                >
                  <FileUp size={14} aria-hidden="true" />
                  Import .sql…
                </button>
              </>
            )}
          </Menu>
          <Button variant="secondary" onClick={() => setLocalLinkOpen(true)}>
            <Link2 size={14} aria-hidden="true" />
            Copy local-only link
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              clearError();
              setSaveOpen(true);
            }}
          >
            <Share2 size={14} aria-hidden="true" />
            Save &amp; share
          </Button>
        </div>
      </div>

      <ExampleChips presets={PRESETS} activeId={presetId} onPick={pickPreset} />

      <Workbench
        input={input}
        onEdit={edit}
        engine={engine}
        baseline={baseline}
        paneExtra={<ExampleList presets={PRESETS} activeId={presetId} onPick={pickPreset} />}
      />

      <LocalLinkDialog open={localLinkOpen} onClose={() => setLocalLinkOpen(false)} input={input} title={title} />

      <Dialog open={pendingImport !== null} onClose={() => setPendingImport(null)} title="Replace unsaved edits?">
        {pendingImport && (
          <div className="space-y-4 text-[13px]">
            <p className="text-fg-muted">Importing this file will replace the current SQL in schema.sql, seed.sql, and query.sql.</p>
            {pendingImport.note && <p className="text-xs text-fg-subtle">{pendingImport.note}</p>}
            {pendingImport.findings.length > 0 && (
              <div className="rounded-md border border-warn/40 bg-warn/10 p-3 text-xs text-warn">
                <p className="font-semibold">Potential secrets detected:</p>
                <FindingList
                  findings={pendingImport.findings}
                  tone={pendingImport.findings.some((f) => f.severity === 'BLOCK') ? 'fault' : 'warn'}
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPendingImport(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={() => applyImport(pendingImport)}>
                Replace files
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {saveOpen && (
        <SaveDialog
          open
          defaultTitle={title}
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
