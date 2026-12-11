import { LOCAL_LINK_MAX_BYTES, MAX_CHARS } from '@repodb/contract';
import { ApiError } from './errors';
import type { RunInput } from './runner/types';
import { scanInput, type FieldFinding } from './secrets';

export type DecodeLocalLinkResult =
  | {
      ok: true;
      title: string;
      input: RunInput;
      warnings: FieldFinding[];
    }
  | {
      ok: false;
      reason: 'invalid' | 'too-large' | 'unsupported-version';
    };

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> | null {
  if (!str || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  try {
    const bin = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(bin.length));
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function encodeLocalLink(input: RunInput, title: string): Promise<string> {
  const findings = scanInput(input);
  const blocks = findings.filter((f) => f.severity === 'BLOCK');
  if (blocks.length > 0) {
    throw new ApiError('SECRET_DETECTED', 422, 'Secret detected in SQL', { findings: blocks });
  }

  const payload = JSON.stringify({
    t: title,
    s: input.schemaSql,
    d: input.seedSql,
    q: input.querySql,
  });

  const raw = new TextEncoder().encode(payload);
  const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  return `v1.${toBase64Url(compressed)}`;
}

export async function decodeLocalLink(fragment: string): Promise<DecodeLocalLinkResult> {
  const clean = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  if (!clean.startsWith('v1.')) {
    if (/^v\d+\./.test(clean)) {
      return { ok: false, reason: 'unsupported-version' };
    }
    return { ok: false, reason: 'invalid' };
  }

  const bytes = fromBase64Url(clean.slice(3));
  if (!bytes) {
    return { ok: false, reason: 'invalid' };
  }

  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let tooLarge = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > LOCAL_LINK_MAX_BYTES) {
        tooLarge = true;
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  } catch {
    if (tooLarge) return { ok: false, reason: 'too-large' };
    return { ok: false, reason: 'invalid' };
  }

  if (tooLarge) {
    return { ok: false, reason: 'too-large' };
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let parsed: unknown;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(combined);
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid' };
  }

  const keys = Object.keys(parsed);
  if (keys.length !== 4 || !keys.every((k) => k === 't' || k === 's' || k === 'd' || k === 'q')) {
    return { ok: false, reason: 'invalid' };
  }

  const rec = parsed as Record<'t' | 's' | 'd' | 'q', unknown>;
  if (
    typeof rec.t !== 'string' ||
    typeof rec.s !== 'string' ||
    typeof rec.d !== 'string' ||
    typeof rec.q !== 'string'
  ) {
    return { ok: false, reason: 'invalid' };
  }

  if (
    rec.t.length > MAX_CHARS.title ||
    rec.s.length > MAX_CHARS.schemaSql ||
    rec.d.length > MAX_CHARS.seedSql ||
    rec.q.length > MAX_CHARS.querySql
  ) {
    return { ok: false, reason: 'invalid' };
  }

  const input: RunInput = {
    schemaSql: rec.s,
    seedSql: rec.d,
    querySql: rec.q,
  };

  return {
    ok: true,
    title: rec.t,
    input,
    warnings: scanInput(input),
  };
}
