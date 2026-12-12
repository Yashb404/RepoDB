import { SIGNED_IN_EXPIRIES, type Expiry } from '@repodb/contract';
import {
  ArrowRight,
  Check,
  Database,
  FileCode2,
  FileDown,
  FileUp,
  FlaskConical,
  Link2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Share2,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FindingList } from '../components/Findings';
import { Link } from '../components/Link';
import { LocalLinkDialog } from '../components/LocalLinkDialog';
import { Notice } from '../components/Notice';
import { SaveDialog } from '../components/SaveDialog';
import { Workbench } from '../components/workbench/Workbench';
import { parseBlueprintLinkInput } from '../core/dashboard';
import type { Flash } from '../core/flash';
import { useDashboard, usePlaygroundSave } from '../core/hooks';
import { pickInput, sameInput } from '../core/input';
import { PRESETS, type Preset } from '../core/presets';
import { blueprintPath, navigate, playgroundPath } from '../core/route';
import type { RunInput } from '../core/runner/types';
import type { EngineApi } from '../core/runner/useEngine';
import { scanInput, type FieldFinding } from '../core/secrets';
import { consumePendingSqlImport, downloadSqlFile, fromSqlFile } from '../core/sqlFile';
import { Badge, Button, Dialog, inputClasses, Menu, menuItemClasses, RelativeTime } from '../ui';

const BLANK_INPUT: RunInput = {
  schemaSql: '-- 1. Define your tables\n',
  seedSql: '-- 2. Insert sample rows\n',
  querySql: '-- 3. Query your data\n',
};

const PRESET_TAGS: Record<string, string[]> = {
  'jsonb-filter': ['JSONB', 'GIN index'],
  'window-ranking': ['Window functions', 'CTE'],
  'index-vs-seq': ['EXPLAIN ANALYZE'],
};

type Replaced = { input: RunInput; presetId: string | null; byTitle: string };

type Props = {
  preset: string | null;
  engine: EngineApi;
  flash: Flash | null;
  onFlash: (flash: Flash | null) => void;
};

export function PlaygroundPage({ preset: initialPresetId, engine, flash, onFlash }: Props) {
  const initialPreset = initialPresetId ? PRESETS.find((p) => p.id === initialPresetId) ?? null : null;
  const [stagedImport] = useState(() => consumePendingSqlImport());
  const [mode, setMode] = useState<'start' | 'editor'>(() => (initialPreset || stagedImport ? 'editor' : 'start'));
  const [input, setInput] = useState<RunInput>(() =>
    stagedImport ? stagedImport.input : initialPreset ? pickInput(initialPreset) : BLANK_INPUT,
  );
  const [presetId, setPresetId] = useState<string | null>(() => (stagedImport ? null : initialPreset?.id ?? null));
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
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
  const [examplesExpanded, setExamplesExpanded] = useState(false);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [shareExpiry, setShareExpiry] = useState<Expiry>('7d');
  const fileRef = useRef<HTMLInputElement>(null);
  const { saving, error: saveError, clearError, save } = usePlaygroundSave();
  const { items: recentItems } = useDashboard({ includeActivity: false });

  const loaded = PRESETS.find((p) => p.id === presetId);
  const baseline = useMemo(() => (loaded ? pickInput(loaded) : null), [loaded]);
  const edited = !baseline || !sameInput(input, baseline);
  const title = customTitle ?? (!edited && loaded ? loaded.title : 'Untitled database');
  const liveFindings = useMemo(() => scanInput(input), [input]);
  const dialogFindings = useMemo(() => (saveOpen ? liveFindings : []), [saveOpen, liveFindings]);

  const edit = (field: keyof RunInput, value: string) => setInput((prev) => ({ ...prev, [field]: value }));

  const openBlank = () => {
    setInput(BLANK_INPUT);
    setPresetId(null);
    setCustomTitle(null);
    setReplaced(null);
    setMode('editor');
  };

  const pickPreset = (preset: Preset) => {
    if (mode === 'start') {
      navigate(playgroundPath(preset.id));
      return;
    }
    if (mode === 'editor') {
      setReplaced(edited ? { input, presetId, byTitle: preset.title } : null);
    }
    setInput(pickInput(preset));
    setPresetId(preset.id);
    setCustomTitle(null);
    setMode('editor');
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
    setMode('editor');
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
    if (mode === 'editor' && edited) {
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

  const openShareLink = () => {
    const slug = parseBlueprintLinkInput(linkInput);
    if (!slug) {
      setLinkError("That isn't a RepoDB link");
      return;
    }
    setLinkError(null);
    navigate(blueprintPath(slug));
  };

  const fileInput = (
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
  );

  if (mode === 'start') {
    const recent = recentItems.slice(0, 3);
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-8 py-6">
        {fileInput}

        {flash?.kind === 'deleted' && (
          <Notice actionLabel="OK" onAction={() => onFlash(null)} onDismiss={() => onFlash(null)}>
            Deleted <em>{flash.title}</em> and all its revisions. Its link now shows “not found”.
          </Notice>
        )}

        <h1 className="text-2xl font-semibold tracking-tight text-fg">New database</h1>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={openBlank}
            className="flex cursor-pointer flex-col items-start gap-2 rounded-xl border border-border bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2/60"
          >
            <FileCode2 size={18} aria-hidden="true" className="text-brand" />
            <div>
              <p className="text-sm font-semibold text-fg">Blank database</p>
              <p className="mt-0.5 text-xs text-fg-muted">Empty schema, seed, and query</p>
            </div>
          </button>

          <button
            type="button"
            aria-expanded={examplesExpanded}
            onClick={() => setExamplesExpanded((e) => !e)}
            className="flex cursor-pointer flex-col items-start gap-2 rounded-xl border border-border bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2/60"
          >
            <FlaskConical size={18} aria-hidden="true" className="text-brand" />
            <div>
              <p className="text-sm font-semibold text-fg">Start from an example</p>
              <p className="mt-0.5 text-xs text-fg-muted">JSONB, window ranking, EXPLAIN ANALYZE</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex cursor-pointer flex-col items-start gap-2 rounded-xl border border-border bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2/60"
          >
            <FileUp size={18} aria-hidden="true" className="text-brand" />
            <div>
              <p className="text-sm font-semibold text-fg">Import a .sql file</p>
              <p className="mt-0.5 text-xs text-fg-muted">Load .sql from disk</p>
            </div>
          </button>

          <form
            className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-surface p-4"
            onSubmit={(e) => {
              e.preventDefault();
              openShareLink();
            }}
          >
            <div className="flex items-center gap-2">
              <Link2 size={18} aria-hidden="true" className="text-brand" />
              <p className="text-sm font-semibold text-fg">Open a share link</p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={linkInput}
                onChange={(e) => {
                  setLinkInput(e.target.value);
                  if (linkError) setLinkError(null);
                }}
                placeholder="Paste URL or slug"
                aria-label="Open a share link"
                className={`${inputClasses} h-8 min-w-0 flex-1`}
              />
              <Button type="submit" size="sm" variant="secondary" aria-label="Open link">
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
            {linkError && <p className="text-xs text-danger">{linkError}</p>}
          </form>
        </div>

        {examplesExpanded && (
          <section aria-label="Examples" className="space-y-3">
            <h2 className="text-sm font-semibold text-fg">Examples</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => pickPreset(preset)}
                  className="flex cursor-pointer flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-all hover:-translate-y-0.5 hover:border-border-strong hover:bg-surface-2/60"
                >
                  <div>
                    <p className="text-sm font-semibold text-fg">{preset.title}</p>
                    <p className="mt-1 text-xs text-fg-muted">{preset.blurb}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(PRESET_TAGS[preset.id] ?? []).map((tag) => (
                      <Badge key={tag}>{tag}</Badge>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {recent.length > 0 && (
          <section aria-label="Your recent blueprints" className="space-y-3">
            <h2 className="text-sm font-semibold text-fg">Your recent blueprints</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {recent.map((bp) => (
                <Link
                  key={bp.slug}
                  to={blueprintPath(bp.slug)}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-surface p-3.5 hover:border-border-strong hover:bg-surface-2/60"
                >
                  <div className="flex items-center gap-2">
                    <Database size={14} aria-hidden="true" className="shrink-0 text-brand" />
                    <span className="truncate text-[13px] font-medium text-fg">{bp.title}</span>
                  </div>
                  <p className="text-xs text-fg-subtle">
                    rev {bp.latestRev} · <RelativeTime iso={bp.updatedAt} />
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  const engineChip =
    engine.status.state === 'ready'
      ? `Postgres ${engine.status.version} · ready`
      : engine.status.state === 'booting'
        ? 'Postgres booting…'
        : 'Postgres error';

  const toolbarLeft = (
    <div className="flex min-w-0 items-center gap-2.5">
      {editingTitle ? (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            setEditingTitle(false);
          }}
        >
          <input
            type="text"
            aria-label="Database title"
            value={customTitle ?? title}
            autoFocus
            onChange={(e) => setCustomTitle(e.target.value)}
            onBlur={() => setEditingTitle(false)}
            className={`${inputClasses} h-7 w-48 text-sm font-medium`}
          />
          <button
            type="submit"
            aria-label="Done editing title"
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-ok hover:bg-surface-2"
          >
            <Check size={14} aria-hidden="true" />
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setCustomTitle(title);
            setEditingTitle(true);
          }}
          className="inline-flex max-w-[8rem] cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-semibold text-fg hover:bg-surface-2 sm:max-w-[14rem]"
        >
          <span className="truncate">{title}</span>
          <Pencil size={12} aria-hidden="true" className="shrink-0 text-fg-subtle" />
        </button>
      )}
      <span className="hidden sm:inline-flex">
        <Badge>{engineChip}</Badge>
      </span>
    </div>
  );

  const toolbarRight = (
    <>
      <Menu
        trigger={<span>Examples</span>}
        triggerAriaLabel="Examples"
        triggerClassName="hidden sm:inline-flex h-8 cursor-pointer items-center rounded-md border border-border bg-surface px-2.5 text-xs text-fg-muted hover:bg-surface-2 hover:text-fg"
      >
        {(close) => (
          <>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="menuitem"
                className={menuItemClasses}
                onClick={() => {
                  pickPreset(p);
                  close();
                }}
              >
                {p.title}
              </button>
            ))}
          </>
        )}
      </Menu>
      <Button
        variant="secondary"
        size="sm"
        aria-label="Save & share"
        onClick={() => {
          clearError();
          setSaveOpen(true);
        }}
      >
        <Share2 size={14} aria-hidden="true" />
        <span className="hidden sm:inline">Save &amp; share</span>
      </Button>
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
                setLocalLinkOpen(true);
                close();
              }}
            >
              <Link2 size={14} aria-hidden="true" />
              Copy local-only link
            </button>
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
            <button
              type="button"
              role="menuitem"
              className={menuItemClasses}
              onClick={() => {
                openBlank();
                close();
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset to blank
            </button>
          </>
        )}
      </Menu>
    </>
  );

  const inspectorShare = (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="inspector-expiry" className="block text-[11px] font-medium text-fg-muted">
          Expiry
        </label>
        <select
          id="inspector-expiry"
          value={shareExpiry}
          onChange={(e) => setShareExpiry(e.target.value as Expiry)}
          className="h-8 w-full rounded-md border border-border bg-surface px-2 text-xs text-fg"
        >
          {SIGNED_IN_EXPIRIES.map((exp) => (
            <option key={exp} value={exp}>
              {exp}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <p className="text-[11px] font-medium text-fg-muted">Included</p>
        <p className="text-xs text-fg-subtle">title, schema.sql, seed.sql, query.sql</p>
      </div>
      <div className="space-y-1">
        <p className="text-[11px] font-medium text-fg-muted">Scanner</p>
        {liveFindings.length === 0 ? (
          <Badge tone="ok">0 findings</Badge>
        ) : (
          <Badge tone="warn">{liveFindings.length} finding(s)</Badge>
        )}
      </div>
      <Button
        variant="primary"
        className="w-full"
        onClick={() => {
          clearError();
          setSaveOpen(true);
        }}
      >
        <Share2 size={14} aria-hidden="true" />
        Save &amp; share
      </Button>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col gap-3">
      {fileInput}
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

      <Workbench
        input={input}
        onEdit={edit}
        engine={engine}
        baseline={baseline}
        toolbarLeft={toolbarLeft}
        toolbarRight={toolbarRight}
        inspectorShare={inspectorShare}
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
          findings={dialogFindings}
          busy={saving}
          error={saveError}
          onCancel={() => setSaveOpen(false)}
          onSave={(choice) => void handleSave(choice)}
        />
      )}
    </div>
  );
}
