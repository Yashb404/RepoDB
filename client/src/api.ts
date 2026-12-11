import type { RunInput } from './runner/types';

// Typed calls to the Express API. Same origin, so no CORS and no base URL.

export type Expiry = '1h' | '24h' | '7d' | '30d';
export type SqlField = keyof RunInput;
export type FieldWarning = { field: SqlField; rule: string; line: number };

export type Blueprint = RunInput & {
  slug: string;
  title: string;
  rev: number;
  latestRev: number;
  forkCount: number;
  forkedFrom: { slug: string; rev: number } | null;
  expiresAt: string;
  createdAt: string;
  message: string;
  warnings: FieldWarning[];
};

/** Returned once by create and fork: the only time the owner token leaves the server. */
export type Created = { slug: string; ownerToken: string; rev: number; expiresAt: string; warnings: FieldWarning[] };

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(code: string, status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Reads the server's {error:{code,message,details}} shape; anything else becomes a generic error. */
export function toApiError(status: number, body: unknown): ApiError {
  const error = (body as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null)?.error;
  if (error && typeof error.code === 'string' && typeof error.message === 'string') {
    return new ApiError(error.code, status, error.message, error.details);
  }
  return new ApiError('INTERNAL', status, `Unexpected response from the server (HTTP ${status}).`);
}

async function call<T>(method: string, path: string, options: { body?: unknown; token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
    });
  } catch {
    throw new ApiError('NETWORK', 0, 'Could not reach the server. Check your connection and try again.');
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw toApiError(res.status, data);
  return data as T;
}

export const api = {
  create: (body: RunInput & { title: string; expiry: Expiry; message?: string }) =>
    call<Created>('POST', '/blueprints', { body }),
  get: (slug: string, rev: number | null) =>
    call<Blueprint>('GET', `/blueprints/${slug}${rev ? `?rev=${rev}` : ''}`),
  addRevision: (slug: string, token: string, body: RunInput & { message: string }) =>
    call<{ slug: string; rev: number; warnings: FieldWarning[] }>('POST', `/blueprints/${slug}/revisions`, { body, token }),
  fork: (slug: string, body: { rev: number; expiry: Expiry }) => call<Created>('POST', `/blueprints/${slug}/forks`, { body }),
  remove: (slug: string, token: string) => call<void>('DELETE', `/blueprints/${slug}`, { token }),
};
