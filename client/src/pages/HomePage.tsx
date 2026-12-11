import { useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import { Notice } from '../components/Notice';
import { PresetStrip } from '../components/PresetStrip';
import { SaveDialog } from '../components/SaveDialog';
import { Workspace } from '../components/Workspace';
import type { Flash } from '../flash';
import { pickInput, sameInput } from '../input';
import { rememberOwner } from '../ownership';
import { PRESETS, type Preset } from '../presets';
import { blueprintPath, navigate } from '../route';
import type { RunInput } from '../runner/types';
import type { EngineApi } from '../runner/useEngine';
import { scanInput } from '../secrets';

// What loading an example replaced, kept so the user can get it back.
type Replaced = { input: RunInput; presetId: string | null; byTitle: string };

type Props = { engine: EngineApi; flash: Flash | null; onFlash: (flash: Flash | null) => void };

// "/": a scratch workspace started from an example. Save turns it into a shareable blueprint.
export function HomePage({ engine, flash, onFlash }: Props) {
  const [input, setInput] = useState<RunInput>(() => pickInput(PRESETS[0] as Preset));
  const [presetId, setPresetId] = useState<string | null>(PRESETS[0]?.id ?? null);
  const [replaced, setReplaced] = useState<Replaced | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<ApiError | null>(null);

  const loaded = PRESETS.find((p) => p.id === presetId);
  const edited = !loaded || !sameInput(input, pickInput(loaded));
  const findings = useMemo(() => (saveOpen ? scanInput(input) : []), [saveOpen, input]);

  const edit = (field: keyof RunInput, value: string) => setInput((prev) => ({ ...prev, [field]: value }));

  const pickPreset = (preset: Preset) => {
    // Only offer undo when there is something to lose.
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

  const save = async (choice: { title: string; expiry: '1h' | '24h' | '7d' | '30d' }) => {
    setSaving(true);
    setSaveError(null);
    try {
      const created = await api.create({ ...input, ...choice });
      rememberOwner(created.slug, created.ownerToken, choice.title);
      onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'saved' });
      navigate(blueprintPath(created.slug));
    } catch (err) {
      setSaveError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
      setSaving(false);
    }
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
        <button
          type="button"
          onClick={() => {
            setSaveError(null);
            setSaveOpen(true);
          }}
          className="label border border-signal px-4 py-2 text-signal-soft transition-colors hover:bg-signal/15"
        >
          Save &amp; share
        </button>
      </div>

      <Workspace input={input} onEdit={edit} engine={engine} />

      {saveOpen && (
        <SaveDialog
          open
          defaultTitle={!edited && loaded ? loaded.title : 'Untitled'}
          findings={findings}
          busy={saving}
          error={saveError}
          onCancel={() => setSaveOpen(false)}
          onSave={(choice) => void save(choice)}
        />
      )}
    </>
  );
}
