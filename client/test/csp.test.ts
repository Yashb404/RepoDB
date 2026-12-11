import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CSP } from '../csp';

interface VercelHeader {
  key: string;
  value: string;
}

interface VercelConfig {
  headers?: Array<{
    source: string;
    headers: VercelHeader[];
  }>;
}

describe('Content-Security-Policy', () => {
  it('vercel.json carries the exact CSP string exported by client/csp.ts', () => {
    const raw = readFileSync(resolve(import.meta.dirname, '../../vercel.json'), 'utf8');
    const parsed = JSON.parse(raw) as VercelConfig;
    const rule = parsed.headers?.find((entry) => entry.source === '/(.*)');
    const header = rule?.headers.find((h) => h.key === 'Content-Security-Policy');
    expect(header?.value).toBe(CSP);
  });
});
