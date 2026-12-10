// Secret scanner shared by the client (early warning) and the server (enforcement).
// It is a guardrail against obvious credential leaks, not a DLP system.
//
// Regex safety: every pattern below is linear-time on adversarial input. Each one either
// uses bounded quantifiers or has its repeated character class disjoint from the character
// that must follow it, so the engine can never split the same text in two different ways.
// The adversarial-input tests in test/scan.test.ts back this up.
// No pattern uses the `g` flag: `RegExp.test` with `g` is stateful (lastIndex) and would skip matches.

export type Severity = 'BLOCK' | 'WARN';

export interface Rule {
  name: string;
  severity: Severity;
  /** Generic rules only fire on a line that no specific rule already flagged. */
  generic?: boolean;
  matches: (line: string) => boolean;
}

export interface Finding {
  rule: string;
  severity: Severity;
  line: number; // 1-based. The matched text is deliberately never returned.
}

// "AKIA" (long-term) or "ASIA" (temporary) + exactly 16 uppercase/digits.
const AWS_KEY_ID = /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/;

// "-----BEGIN PRIVATE KEY-----", optionally with up to 3 words such as RSA, EC, OPENSSH, ENCRYPTED.
const PRIVATE_KEY = /-----BEGIN (?:[A-Z0-9]{1,20} ){0,3}PRIVATE KEY-----/;

// scheme://user:password@ . User excludes ':' '@' '/' whitespace; password excludes '@' '/' whitespace.
const CREDENTIAL_URI = /\b[a-z][a-z0-9+.-]{0,30}:\/\/[^\s:@/]{1,256}:[^\s@/]{1,256}@/i;

// header.payload.signature, where header and payload are base64url JSON (so they start with "eyJ").
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;

// Candidate tokens for the entropy check: 32+ chars from the base64/base64url alphabet.
const TOKEN_CANDIDATE = /[A-Za-z0-9+/_=-]{32,}/g; // `g` is safe here: used only with matchAll, never .test
const HEX_OR_UUID = /^[0-9a-f-]+$/i; // hashes and UUIDs are common in seed data and not secrets
const ENTROPY_THRESHOLD = 4.0; // bits per character; see DESIGN.md for how this was chosen

/** Shannon entropy in bits per character. Random base64 is ~5; English-like identifiers are lower. */
export function shannonEntropy(text: string): number {
  const counts = new Map<string, number>();
  for (const ch of text) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let bits = 0;
  for (const count of counts.values()) {
    const p = count / text.length;
    bits -= p * Math.log2(p);
  }
  return bits;
}

function looksLikeRandomToken(token: string): boolean {
  if (HEX_OR_UUID.test(token)) return false;
  const mixed = /[a-z]/.test(token) && /[A-Z]/.test(token) && /[0-9]/.test(token);
  return mixed && shannonEntropy(token) >= ENTROPY_THRESHOLD;
}

export const RULES: readonly Rule[] = [
  { name: 'aws-access-key-id', severity: 'BLOCK', matches: (line) => AWS_KEY_ID.test(line) },
  { name: 'private-key', severity: 'BLOCK', matches: (line) => PRIVATE_KEY.test(line) },
  { name: 'credential-uri', severity: 'BLOCK', matches: (line) => CREDENTIAL_URI.test(line) },
  { name: 'jwt', severity: 'WARN', matches: (line) => JWT.test(line) },
  {
    name: 'high-entropy-token',
    severity: 'WARN',
    generic: true,
    matches: (line) => [...line.matchAll(TOKEN_CANDIDATE)].some((m) => looksLikeRandomToken(m[0])),
  },
];

export function scan(text: string): Finding[] {
  const findings: Finding[] = [];
  text.split('\n').forEach((lineText, index) => {
    let lineFlagged = false;
    for (const rule of RULES) {
      if (rule.generic && lineFlagged) continue;
      if (rule.matches(lineText)) {
        findings.push({ rule: rule.name, severity: rule.severity, line: index + 1 });
        lineFlagged = true;
      }
    }
  });
  return findings;
}

export function hasBlocking(findings: readonly Finding[]): boolean {
  return findings.some((f) => f.severity === 'BLOCK');
}
