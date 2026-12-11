import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const md = readFileSync(resolve(ROOT, 'docs/TRACEABILITY.md'), 'utf8');

// Match single- or double-backticked citations: `path/to/file.ts › ...` or ``path/to/file.ts › ...``
const citationRe = /``([A-Za-z0-9_./-]+\.tsx?\s+›\s+.+?)``|`([A-Za-z0-9_./-]+\.tsx?\s+›\s+[^`]+)`/g;
const citations = [...md.matchAll(citationRe)].map((m) => m[1] ?? m[2] ?? '');

if (citations.length === 0) {
  console.error('No test citations found in docs/TRACEABILITY.md');
  process.exit(1);
}

const fileCache = new Map<string, string>();
const errors: string[] = [];

for (const citation of citations) {
  const parts = citation.split(' › ').map((s) => s.trim());
  const filePath = parts[0];
  const testName = parts[parts.length - 1];
  const describes = parts.slice(1, -1);

  if (!filePath || !testName) {
    errors.push(`Malformed citation: ${citation}`);
    continue;
  }

  let content = fileCache.get(filePath);
  if (content === undefined) {
    try {
      content = readFileSync(resolve(ROOT, filePath), 'utf8');
      fileCache.set(filePath, content);
    } catch {
      errors.push(`Missing file "${filePath}" in citation: ${citation}`);
      continue;
    }
  }

  for (const desc of describes) {
    if (!content.includes(desc)) {
      errors.push(`Describe "${desc}" not found in ${filePath} (citation: ${citation})`);
    }
  }

  const foundTest =
    content.includes(`'${testName}'`) ||
    content.includes(`"${testName}"`) ||
    content.includes(`\`${testName}\``);
  if (!foundTest) {
    errors.push(`Test "${testName}" not found in ${filePath} (citation: ${citation})`);
  }
}

if (errors.length > 0) {
  console.error('Traceability check failed:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`Traceability check passed: ${citations.length} citations verified.`);
