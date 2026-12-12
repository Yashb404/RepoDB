import type { Expiry } from '@repodb/contract';
import { Link2, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { scanInput } from '../core/secrets';
import { Button } from '../ui';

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

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
          <p className="mt-0.5 text-[13px] text-fg-muted">Scratch workspace. Runs in this tab; nothing is uploaded until you save.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
