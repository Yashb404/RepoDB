import type { Expiry } from '@repodb/contract';
import { useMemo, useState } from 'react';
import { LocalLinkDialog } from '../components/LocalLinkDialog';
import { Notice } from '../components/Notice';
import { PresetStrip } from '../components/PresetStrip';
import { SaveDialog } from '../components/SaveDialog';
import { Workspace } from '../components/Workspace';
import type { Flash } from '../core/flash';
import { usePlaygroundSave } from '../core/hooks';
import { pickInput, sameInput } from '../core/input';
import { PRESETS, type Preset } from '../core/presets';
import { blueprintPath, navigate } from '../core/route';
import type { RunInput } from '../core/runner/types';
import type { EngineApi } from '../core/runner/useEngine';
import { scanInput } from '../core/secrets';

type Replaced = { input: RunInput; presetId: string | null; byTitle: string };

type Props = {
  preset: string | null;
  engine: EngineApi;
  flash: Flash | null;
  onFlash: (flash: Flash | null) => void;
};

export function PlaygroundPage({ preset: initialPresetId, engine, flash, onFlash }: Props) {
  const initialPreset = PRESETS.find((p) => p.id === initialPresetId) ?? (PRESETS[0] as Preset);
  const [input, setInput] = useState<RunInput>(() => pickInput(initialPreset));
  const [presetId, setPresetId] = useState<string | null>(initialPreset.id);
  const [replaced, setReplaced] = useState<Replaced | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [localLinkOpen, setLocalLinkOpen] = useState(false);
  const { saving, error: saveError, clearError, save } = usePlaygroundSave();

  const loaded = PRESETS.find((p) => p.id === presetId);
  const edited = !loaded || !sameInput(input, pickInput(loaded));
  const findings = useMemo(() => (saveOpen ? scanInput(input) : []), [saveOpen, input]);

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

  const handleSave = async (choice: { title: string; expiry: Expiry }) => {
    const created = await save(input, choice.title, choice.expiry);
    if (!created) return;
    onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'saved' });
    navigate(blueprintPath(created.slug));
  };

  return (
    <>
      {flash?.kind === 'deleted' && (
        <Notice actionLabel="OK" onAction={() => onFlash(null)} onDismiss={() => onFlash(null)}>
          Deleted <em>{flash.title}</em> and all its revisions. Its link now shows “not found”.
        </Notice>
      )}
      <PresetStrip presets={PRESETS} activeId={presetId} onPick={pickPreset} />
      {replaced && (
        <Notice actionLabel="Undo" onAction={undoReplace} onDismiss={() => setReplaced(null)}>
          Loaded <em>{replaced.byTitle}</em> in place of your edited SQL.
        </Notice>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] text-chalk-dim">Scratch workspace. Nothing is uploaded until you save.</p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLocalLinkOpen(true)}
            className="label border border-rule px-4 py-2 text-chalk-dim transition-colors hover:border-chalk-faint hover:text-chalk"
          >
            Copy local-only link
          </button>
          <button
            type="button"
            onClick={() => {
              clearError();
              setSaveOpen(true);
            }}
            className="label border border-signal px-4 py-2 text-signal-soft transition-colors hover:bg-signal/15"
          >
            Save &amp; share
          </button>
        </div>
      </div>

      <Workspace input={input} onEdit={edit} engine={engine} />

      <LocalLinkDialog
        open={localLinkOpen}
        onClose={() => setLocalLinkOpen(false)}
        input={input}
        title={!edited && loaded ? loaded.title : 'Untitled'}
      />

      {saveOpen && (
        <SaveDialog
          open
          defaultTitle={!edited && loaded ? loaded.title : 'Untitled'}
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
