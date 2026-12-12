import { FileCode2 } from 'lucide-react';
import type { InputDiff } from '../core/diff';

const FILE_NAME = { schemaSql: 'schema.sql', seedSql: 'seed.sql', querySql: 'query.sql' } as const;

/** GitHub-style "files changed": one block per SQL file with its hunks, unchanged files collapsed to one line. */
export function DiffView({ diff }: { diff: InputDiff }) {
  const changedFiles = diff.fields.filter((f) => f.hunks.length > 0).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-fg-muted">
        <span>
          {changedFiles} file{changedFiles === 1 ? '' : 's'} changed
        </span>
        <span className="font-code text-xs text-ok">+{diff.added}</span>
        <span className="font-code text-xs text-danger">−{diff.removed}</span>
        <DiffStat added={diff.added} removed={diff.removed} />
      </div>

      {diff.fields.map((field) => (
        <div key={field.field} className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface-2 px-3 py-2">
            <FileCode2 size={15} aria-hidden="true" className="text-fg-muted" />
            <h3 className="font-code text-[12.5px] text-fg">{FILE_NAME[field.field]}</h3>
            {field.hunks.length === 0 ? (
              <span className="ml-auto text-xs text-fg-subtle">No changes</span>
            ) : (
              <span className="ml-auto flex items-center gap-2 font-code text-xs">
                <span className="text-ok">+{field.added}</span>
                <span className="text-danger">−{field.removed}</span>
                <DiffStat added={field.added} removed={field.removed} />
              </span>
            )}
          </div>

          {field.hunks.length > 0 && (
            <div className="overflow-x-auto font-code text-[12px]">
              {field.hunks.map((hunk, hi) => (
                <div key={hi}>
                  <div className="bg-brand/5 px-3 py-1 text-[11px] text-fg-subtle">
                    @@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@
                  </div>
                  {hunk.lines.map((line, li) => {
                    const rowClass =
                      line.kind === 'add' ? 'bg-ok/10' : line.kind === 'del' ? 'bg-danger/10' : '';
                    const markClass = line.kind === 'add' ? 'text-ok' : line.kind === 'del' ? 'text-danger' : 'text-fg-subtle';
                    const marker = line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ' ';
                    return (
                      <div key={li} className={`grid grid-cols-[3rem_3rem_1.5rem_1fr] leading-5 ${rowClass}`}>
                        <span className="border-r border-border/60 pr-2 text-right text-fg-subtle select-none">{line.oldNo ?? ''}</span>
                        <span className="border-r border-border/60 pr-2 text-right text-fg-subtle select-none">{line.newNo ?? ''}</span>
                        <span className={`text-center select-none ${markClass}`}>{marker}</span>
                        <pre className="pr-3 break-all whitespace-pre-wrap text-fg">{line.text}</pre>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Five little squares, green for added and red for removed, like GitHub's diffstat. */
function DiffStat({ added, removed }: { added: number; removed: number }) {
  const total = added + removed;
  const green = total === 0 ? 0 : Math.round((added / total) * 5);
  const red = total === 0 ? 0 : Math.min(5 - green, Math.max(removed > 0 ? 1 : 0, Math.round((removed / total) * 5)));
  return (
    <span aria-hidden="true" className="flex gap-px">
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={`size-2 rounded-[2px] ${i < green ? 'bg-ok' : i < green + red ? 'bg-danger' : 'bg-surface-3'}`} />
      ))}
    </span>
  );
}
