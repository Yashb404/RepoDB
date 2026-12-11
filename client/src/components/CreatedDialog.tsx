import { useAuth, signInHref } from '../core/auth';
import { blueprintPath } from '../core/route';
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
        {how === 'forked' && <p className="text-xs text-chalk-dim">Forked into your own copy.</p>}
        {user ? (
          <>
            <p className="text-xs font-medium text-ok">✓ Saved to your account (@{user.login})</p>
            <CopyField value={url} label="Share link" />
            <details className="rounded-sm border border-rule bg-ink-950/60 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-chalk-dim hover:text-chalk">
                Owner key (optional)
              </summary>
              <div className="mt-3 space-y-2">
                <p className="text-[11px] leading-relaxed text-chalk-dim">
                  You don&apos;t need this while signed in. Use it to edit from a browser where you&apos;re not signed in, or from scripts.
                </p>
                <SecretField value={ownerToken} label="Owner key" />
              </div>
            </details>
          </>
        ) : (
          <>
            <CopyField value={url} label="1. Share link" />
            <div className="space-y-2">
              <p className="text-xs text-signal-soft">
                2. Your owner key — this is the only way to edit or delete this blueprint. It&apos;s shown once and we can&apos;t recover it.
              </p>
              <SecretField value={ownerToken} label="Owner key" defaultRevealed />
              <p className="text-[11px] text-chalk-dim">Also saved in this browser&apos;s localStorage.</p>
            </div>
            {enabled && (
              <div className="rounded-sm border border-rule bg-ink-950/60 p-3 text-xs">
                <a href={signInHref(blueprintPath(slug))} className="font-medium text-signal-soft underline underline-offset-4 hover:text-chalk">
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
