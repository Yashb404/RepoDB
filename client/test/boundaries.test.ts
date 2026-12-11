import { readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function findTsx(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findTsx(full));
    else if (entry.name.endsWith('.tsx')) found.push(full);
  }
  return found;
}

describe('client/src/core boundaries', () => {
  it('contains zero .tsx files (headless core)', () => {
    const coreDir = path.resolve(import.meta.dirname, '../src/core');
    expect(findTsx(coreDir)).toEqual([]);
  });
});
