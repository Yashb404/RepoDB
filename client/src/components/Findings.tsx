import type { FieldWarning } from '@repodb/contract';
import { FIELD_LABEL } from '../core/secrets';

// "Seed, line 2 · aws-access-key-id". Rule names and line numbers only: the matched text is never shown.
export function FindingList({ findings, tone }: { findings: FieldWarning[]; tone: 'fault' | 'warn' }) {
  if (findings.length === 0) return null;
  const color = tone === 'fault' ? 'text-fault' : 'text-signal-soft';
  return (
    <ul className={`mt-1.5 space-y-0.5 font-code text-[12px] ${color}`}>
      {findings.map((f, i) => (
        <li key={i}>
          {FIELD_LABEL[f.field]}, line {f.line} · {f.rule}
        </li>
      ))}
    </ul>
  );
}
