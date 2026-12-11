import type { InputDiff } from '../core/diff';
import { FIELD_LABEL } from '../core/secrets';
import { Badge, Card } from '../ui';

export function DiffView({ diff }: { diff: InputDiff }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-chalk-dim">Total changes:</span>
        <Badge tone="ok">+{diff.added}</Badge>
        <Badge tone="danger">−{diff.removed}</Badge>
      </div>

      {diff.fields.map((field) => (
        <Card key={field.field} className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-chalk">{FIELD_LABEL[field.field]}</h3>
            {field.hunks.length === 0 ? (
              <span className="text-xs text-chalk-faint">No changes</span>
            ) : (
              <div className="flex items-center gap-1.5">
                <Badge tone="ok">+{field.added}</Badge>
                <Badge tone="danger">−{field.removed}</Badge>
              </div>
            )}
          </div>

          {field.hunks.length > 0 && (
            <div className="overflow-x-auto rounded-sm border border-rule bg-ink-950 font-code text-xs">
              {field.hunks.map((hunk, hi) => (
                <div key={hi} className="border-b border-rule/60 last:border-b-0">
                  <div className="bg-ink-900/70 px-3 py-1 text-[11px] text-chalk-faint">
                    @@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@
                  </div>
                  {hunk.lines.map((line, li) => {
                    const rowClass =
                      line.kind === 'add'
                        ? 'bg-ok/10 text-ok'
                        : line.kind === 'del'
                          ? 'bg-fault/10 text-fault'
                          : 'text-chalk-dim';
                    const marker = line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ' ';
                    return (
                      <div key={li} className={`grid grid-cols-[3rem_3rem_1.25rem_1fr] px-2 py-0.5 leading-5 ${rowClass}`}>
                        <span className="select-none pr-2 text-right text-chalk-faint">{line.oldNo ?? ''}</span>
                        <span className="select-none pr-2 text-right text-chalk-faint">{line.newNo ?? ''}</span>
                        <span className="select-none text-center">{marker}</span>
                        <pre className="whitespace-pre-wrap break-all">{line.text}</pre>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
