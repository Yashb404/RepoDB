// Secret scanner shared by the client (early warning) and the server (enforcement).
// Rules are added in the next slice, test-first. This slice only fixes the public shape.

export type Severity = 'BLOCK' | 'WARN';

export interface Rule {
  name: string;
  severity: Severity;
  pattern: RegExp;
}

export interface Finding {
  rule: string;
  severity: Severity;
  line: number; // 1-based. The matched text is deliberately never returned.
}

export const RULES: readonly Rule[] = [];

export function scan(text: string): Finding[] {
  const findings: Finding[] = [];
  const lines = text.split('\n');
  lines.forEach((lineText, index) => {
    for (const rule of RULES) {
      if (rule.pattern.test(lineText)) {
        findings.push({ rule: rule.name, severity: rule.severity, line: index + 1 });
      }
    }
  });
  return findings;
}
