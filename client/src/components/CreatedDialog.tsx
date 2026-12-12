import { useAuth, signInHref } from '../core/auth';
import { blueprintPath } from '../core/route';
import { toast } from '../core/toast';
import { Button, CopyField, Dialog, SecretField } from '../ui';

export function CreatedDialog({
  slug,
  ownerToken,
  how,
  onDone,
}: {
  slug: string;
  ownerToken: string;
  how: 'saved' | 'forked';
  onDone: () => void;
}) {
  const { enabled, user } = useAuth();
  const url = `${window.location.origin}${blueprintPath(slug)}`;

  return (
    <Dialog open onClose={onDone} title={how === 'forked' ? 'Forked blueprint' : 'Blueprint saved'}>
      <section aria-label="Share" className="space-y-4">
        {how === 'forked' && <p className="text-[13px] text-fg-muted">Forked into your own copy. Edit it freely; the original stays as it was.</p>}
        {user ? (
          <>
            <p className="rounded-md border border-ok/30 bg-ok/10 px-3 py-2 text-[13px] font-medium text-ok">✓ Saved to your account (@{user.login})</p>
            <CopyField value={url} label="Share link" onCopy={() => toast('Link copied', { tone: 'ok' })} />
            <details className="rounded-md border border-border bg-surface-2 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-fg-muted hover:text-fg">
                Owner key (optional)
              </summary>
              <div className="mt-3 space-y-2">
                <p className="text-xs leading-relaxed text-fg-muted">
                  You don&apos;t need this while signed in. Use it to edit from a browser where you&apos;re not signed in, or from scripts.
                </p>
                <SecretField value={ownerToken} label="Owner key" onCopy={() => toast('Owner key copied', { tone: 'ok' })} />
              </div>
            </details>
          </>
        ) : (
          <>
            <CopyField value={url} label="1. Share link" onCopy={() => toast('Link copied', { tone: 'ok' })} />
            <div className="space-y-2">
              <p className="text-[13px] text-warn">
                2. Your owner key — this is the only way to edit or delete this blueprint. It&apos;s shown once and we can&apos;t recover it.
              </p>
              <SecretField value={ownerToken} label="Owner key" defaultRevealed onCopy={() => toast('Owner key copied', { tone: 'ok' })} />
              <p className="text-xs text-fg-subtle">Also saved in this browser&apos;s localStorage.</p>
            </div>
            {enabled && (
              <div className="rounded-md border border-brand/30 bg-brand/5 p-3 text-[13px]">
                <a href={signInHref(blueprintPath(slug))} className="font-medium text-brand-fg underline underline-offset-4 hover:text-fg">
                  Sign in with GitHub so you never need the key →
                </a>
              </div>
            )}
          </>
        )}

        <div className="flex justify-end pt-1">
          <Button variant="primary" onClick={onDone}>
            Done
          </Button>
        </div>
      </section>
    </Dialog>
  );
}
