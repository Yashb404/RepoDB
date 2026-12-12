import type {
  AcceptProposalResult,
  ActivityEvent,
  ActivityEventType,
  AddRevisionRequest,
  AddRevisionResult,
  AuthMe,
  AuthUser,
  Author,
  BlueprintSummary,
  BlueprintView,
  Created,
  CreateBlueprintRequest,
  CreateProposalRequest,
  CreateProposalResult,
  DeclineProposalResult,
  Expiry,
  FieldWarning,
  ForkRequest,
  LookupRequest,
  LookupResponse,
  MyBlueprint,
  MyProposal,
  PatchBlueprintRequest,
  ProposalDetail,
  ProposalStatus,
  ProposalSummary,
  RevisionList,
  RevisionSummary,
  SqlField,
} from '@repodb/contract';
import type { RunInput } from './runner/types';

// Typed calls to the Express API, using shared wire types from @repodb/contract.

export type {
  AcceptProposalResult,
  ActivityEvent,
  ActivityEventType,
  AddRevisionResult,
  AuthMe,
  AuthUser,
  Author,
  BlueprintSummary,
  BlueprintView as Blueprint,
  Created,
  CreateProposalRequest,
  CreateProposalResult,
  DeclineProposalResult,
  Expiry,
  FieldWarning,
  MyBlueprint,
  MyProposal,
  ProposalDetail,
  ProposalStatus,
  ProposalSummary,
  RevisionList,
  RevisionSummary,
  SqlField,
};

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

export function createApi(baseUrl = '') {
  async function call<T>(method: string, path: string, options: { body?: unknown; token?: string | null } = {}): Promise<T> {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.token) headers.Authorization = `Bearer ${options.token}`;

    let res: Response;
    try {
      res = await fetch(`${baseUrl}/api${path}`, {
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

  return {
    lookup: (slugs: string[]) => call<LookupResponse>('POST', '/blueprints/lookup', { body: { slugs } satisfies LookupRequest }),
    create: (body: RunInput & CreateBlueprintRequest) => call<Created>('POST', '/blueprints', { body }),
    get: (slug: string, rev: number | null) =>
      call<BlueprintView>('GET', `/blueprints/${slug}${rev ? `?rev=${rev}` : ''}`),
    listRevisions: (slug: string) => call<RevisionList>('GET', `/blueprints/${slug}/revisions`),
    addRevision: (slug: string, token: string | null, body: RunInput & AddRevisionRequest) =>
      call<AddRevisionResult>('POST', `/blueprints/${slug}/revisions`, { body, token }),
    fork: (slug: string, body: ForkRequest) => call<Created>('POST', `/blueprints/${slug}/forks`, { body }),
    remove: (slug: string, token: string | null) => call<void>('DELETE', `/blueprints/${slug}`, { token }),
    claim: (slug: string, token: string) => call<{ slug: string }>('POST', `/blueprints/${slug}/claim`, { token }),
    regenerateKey: (slug: string, token: string | null) =>
      call<{ ownerToken: string }>('POST', `/blueprints/${slug}/key`, { token }),
    setShowAuthor: (slug: string, showAuthor: boolean) =>
      call<{ slug: string; showAuthor: boolean }>('PATCH', `/blueprints/${slug}`, {
        body: { showAuthor } satisfies PatchBlueprintRequest,
      }),
    me: () => call<AuthMe>('GET', '/auth/me'),
    logout: () => call<void>('POST', '/auth/logout'),
    myBlueprints: () => call<MyBlueprint[]>('GET', '/me/blueprints'),
    myProposals: (status: 'open' | 'all' = 'open') => call<MyProposal[]>('GET', `/me/proposals?status=${status}`),
    myActivity: () => call<ActivityEvent[]>('GET', '/me/activity'),
    deleteAccount: () => call<void>('DELETE', '/me'),
    propose: (parentSlug: string, token: string | null, body: CreateProposalRequest) =>
      call<CreateProposalResult>('POST', `/blueprints/${parentSlug}/proposals`, { body, token }),
    listProposals: (
      parentSlug: string,
      token: string | null,
      options: { status?: 'open' | 'all' | undefined; from?: string | undefined } = {},
    ) => {
      const params = new URLSearchParams();
      if (options.status) params.set('status', options.status);
      if (options.from) params.set('from', options.from);
      const qs = params.toString();
      return call<ProposalSummary[]>('GET', `/blueprints/${parentSlug}/proposals${qs ? `?${qs}` : ''}`, { token });
    },
    getProposal: (parentSlug: string, num: number, token: string | null) =>
      call<ProposalDetail>('GET', `/blueprints/${parentSlug}/proposals/${num}`, { token }),
    acceptProposal: (parentSlug: string, num: number, token: string | null) =>
      call<AcceptProposalResult>('POST', `/blueprints/${parentSlug}/proposals/${num}/accept`, { token }),
    declineProposal: (parentSlug: string, num: number, token: string | null) =>
      call<DeclineProposalResult>('POST', `/blueprints/${parentSlug}/proposals/${num}/decline`, { token }),
  };
}

export type ApiClient = ReturnType<typeof createApi>;
export const api = createApi();
