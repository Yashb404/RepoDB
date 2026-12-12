import type { BlueprintView } from '@repodb/contract';
import { useState, type ReactNode } from 'react';
import { badgeMarkdown } from '../../core/badge';
import type { BlueprintBusy } from '../../core/hooks';
import { blueprintPath } from '../../core/route';
import { toast } from '../../core/toast';
import { Button, ConfirmDangerDialog, CopyField, Dialog, SecretField } from '../../ui';

type Props = {
  blueprint: BlueprintView;
  login: string | null;
  hasLocalKey: boolean;
  showAuthor: boolean;
  busy: BlueprintBusy;
  onLinkToAccount: () => void;
  onRegenerateKey: () => Promise<string | null>;
  onForgetKey: () => void;
  onAttribution: (next: boolean) => void;
  onDelete: () => Promise<void>;
};

/** Owner settings in sections: sharing, ownership, attribution, then the danger zone. */
export function SettingsTab(props: Props) {
  const { blueprint: bp, busy } = props;
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [pinRev, setPinRev] = useState(false);

  return (
    <section aria-label="Settings" className="max-w-3xl space-y-5">
      <Section title="Sharing" description="Anyone with this link can view, run and fork. There is no public listing or search.">
        <CopyField
          value={`${window.location.origin}${blueprintPath(bp.slug)}`}
          label="Share link"
          onCopy={() => toast('Link copied', { tone: 'ok' })}
        />
        <div className="space-y-2 border-t border-border/60 pt-3">
          <CopyField
            value={badgeMarkdown(window.location.origin, bp.slug, pinRev ? bp.rev : null)}
            label="Open in RepoDB badge"
            onCopy={() => toast('Badge copied', { tone: 'ok' })}
          />
          <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              checked={pinRev}
              onChange={(e) => setPinRev(e.target.checked)}
              className="size-3.5 accent-brand"
            />
            Link to this revision (?rev={bp.rev})
          </label>
        </div>
      </Section>

      <Section title="Ownership" description="Who can save revisions, accept proposals and delete this blueprint.">
        <ul className="space-y-1 text-[13px] text-fg-muted">
          {bp.ownedByYou && props.login && <li className="text-ok">✓ Linked to your account (@{props.login})</li>}
          {props.hasLocalKey && <li>Owner key saved in this browser.</li>}
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          {props.login && props.hasLocalKey && !bp.ownedByYou && (
            <Button variant="primary" size="sm" disabled={busy !== null} onClick={props.onLinkToAccount}>
              Link to my account
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            disabled={busy !== null}
            onClick={() =>
              void props.onRegenerateKey().then((key) => {
                if (!key) return;
                setNewKey(key);
                toast('Owner key regenerated', { tone: 'ok' });
              })
            }
          >
            Regenerate owner key
          </Button>
          {bp.ownedByYou && props.hasLocalKey && (
            <Button variant="ghost" size="sm" onClick={props.onForgetKey}>
              Forget key in this browser
            </Button>
          )}
        </div>
      </Section>

      {bp.ownedByYou && (
        <Section title="Attribution" description="Off by default for privacy. When on, visitors see your GitHub handle and avatar on this blueprint.">
          <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-fg">
            <input
              type="checkbox"
              checked={props.showAuthor}
              disabled={busy !== null}
              onChange={() => props.onAttribution(!props.showAuthor)}
              className="size-4 accent-brand"
            />
            Show my GitHub name on this blueprint
          </label>
        </Section>
      )}

      <div className="overflow-hidden rounded-lg border border-danger/40">
        <h2 className="border-b border-danger/30 bg-danger/5 px-5 py-3 text-sm font-semibold text-danger">Danger zone</h2>
        <div className="flex flex-wrap items-center justify-between gap-4 bg-surface px-5 py-4">
          <div>
            <p className="text-[13px] font-medium text-fg">Delete this blueprint</p>
            <p className="text-xs text-fg-muted">
              Deletes all {bp.latestRev} revision{bp.latestRev === 1 ? '' : 's'} and its proposals. The link returns “not found” at once.
            </p>
          </div>
          <Button variant="danger" onClick={() => setDeleteOpen(true)}>
            Delete blueprint
          </Button>
        </div>
      </div>

      <ConfirmDangerDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete blueprint?"
        description={`This permanently deletes "${bp.title}" and all ${bp.latestRev} revision(s).`}
        confirmWord={bp.title}
        confirmLabel="Delete blueprint"
        busy={busy === 'delete'}
        onConfirm={props.onDelete}
      />

      <Dialog open={newKey !== null} onClose={() => setNewKey(null)} title="New owner key">
        <div className="space-y-3">
          <p className="text-[13px] text-fg-muted">Your previous owner key stopped working immediately. Save this new key; it is shown once.</p>
          {newKey && <SecretField value={newKey} label="New owner key" defaultRevealed onCopy={() => toast('Owner key copied', { tone: 'ok' })} />}
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setNewKey(null)}>
              Done
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface">
      <div className="border-b border-border px-5 py-3">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        <p className="mt-0.5 text-xs text-fg-muted">{description}</p>
      </div>
      <div className="space-y-2 px-5 py-4">{children}</div>
    </div>
  );
}
