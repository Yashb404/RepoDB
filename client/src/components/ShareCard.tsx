import { useState } from 'react';

type Props = { slug: string; ownerToken: string; how: 'saved' | 'forked'; onDone: () => void };

// Shown once, right after a save or fork: the link to share and the owner token.
export function ShareCard({ slug, ownerToken, how, onDone }: Props) {
  const link = `${window.location.origin}/b/${slug}`;
  return (
    <section aria-label="Share" className="sheet reveal space-y-3 border-ok/50 px-4 py-4">
      <p className="label text-ok">✓ {how === 'saved' ? 'Saved' : 'Forked'}: this is your blueprint</p>
      <CopyRow label="Share link" value={link} />
      <CopyRow label="Owner token" value={ownerToken} secret />
      <p className="text-[11.5px] leading-relaxed text-chalk-dim">
        This browser remembers the owner token, so you can save revisions and delete from here. The server keeps only a hash
        of it and <strong className="text-chalk">cannot show it again</strong>: copy it if you want to edit from another browser.
        Anyone with the link can read and fork, but not change, this blueprint.
      </p>
      <button type="button" onClick={onDone} className="label text-chalk-dim underline underline-offset-4 hover:text-chalk">
        Done
      </button>
    </section>
  );
}

function CopyRow({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="label w-28 shrink-0">{label}</span>
      <code className={`min-w-0 flex-1 truncate border border-rule bg-ink-950 px-2.5 py-1.5 font-code text-[12.5px] ${secret ? 'text-signal-soft' : 'text-chalk'}`}>
        {value}
      </code>
      <button
        type="button"
        className="label border border-rule px-3 py-1.5 hover:border-chalk-faint"
        onClick={() =>
          navigator.clipboard.writeText(value).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
