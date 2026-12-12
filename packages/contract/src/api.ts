import type { Expiry } from './limits.js';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'SECRET_DETECTED'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: unknown;
    requestId: string;
  };
}

export type SqlField = 'schemaSql' | 'seedSql' | 'querySql';
export interface FieldWarning {
  field: SqlField;
  rule: string;
  line: number;
}

export interface ForkedFrom {
  slug: string;
  rev: number;
}

export interface Author {
  login: string;
  avatarUrl: string | null;
}

export interface BlueprintView {
  slug: string;
  title: string;
  rev: number;
  latestRev: number;
  forkCount: number;
  forkedFrom: ForkedFrom | null;
  ownedByYou: boolean;
  author: Author | null;
  expiresAt: string;
  createdAt: string;
  message: string;
  schemaSql: string;
  seedSql: string;
  querySql: string;
  warnings: FieldWarning[];
}

export interface Created {
  slug: string;
  ownerToken: string;
  rev: number;
  expiresAt: string;
  warnings: FieldWarning[];
}

export interface RevisionSummary {
  rev: number;
  message: string;
  createdAt: string;
}

export interface RevisionList {
  slug: string;
  latestRev: number;
  revisions: RevisionSummary[];
}

export interface AddRevisionResult {
  slug: string;
  rev: number;
  warnings: FieldWarning[];
}

export interface AuthUser {
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface AuthMe {
  enabled: boolean;
  user: AuthUser | null;
}

export interface BlueprintSummary {
  slug: string;
  title: string;
  latestRev: number;
  forkCount: number;
  forkedFrom: ForkedFrom | null;
  openProposals: number | null;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  lastMessage: string;
}

export interface MyBlueprint extends BlueprintSummary {
  showAuthor: boolean;
  openProposals: number;
}

export interface MyProposal {
  blueprintSlug: string;
  blueprintTitle: string;
  number: number;
  title: string;
  fromSlug: string;
  createdAt: string;
}

export type ActivityEventType = 'revision' | 'fork' | 'proposal_opened' | 'proposal_accepted' | 'proposal_declined';

export interface ActivityEvent {
  type: ActivityEventType;
  at: string;
  blueprintSlug: string;
  blueprintTitle: string;
  rev?: number;
  proposalNumber?: number;
  message?: string;
}

export interface LookupRequest {
  slugs: string[];
}

export interface LookupResponse {
  blueprints: BlueprintSummary[];
}

export interface CreateBlueprintRequest {
  title?: string | undefined;
  schemaSql?: string | undefined;
  seedSql?: string | undefined;
  querySql?: string | undefined;
  message?: string | undefined;
  expiry?: Expiry | undefined;
}

export interface AddRevisionRequest {
  schemaSql?: string | undefined;
  seedSql?: string | undefined;
  querySql?: string | undefined;
  message?: string | undefined;
}

export interface ForkRequest {
  rev?: number | undefined;
  expiry?: Expiry | undefined;
}

export interface PatchBlueprintRequest {
  showAuthor: boolean;
}

export type ProposalStatus = 'open' | 'accepted' | 'declined';

export interface ProposalSummary {
  number: number;
  title: string;
  status: ProposalStatus;
  fromSlug: string;
  fromRev: number;
  baseRev: number;
  acceptedRev: number | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ProposalDetail extends ProposalSummary {
  body: string;
  schemaSql: string;
  seedSql: string;
  querySql: string;
  warnings: FieldWarning[];
  parentLatestRev: number;
  revisionsSinceBase: number;
}

export interface CreateProposalRequest {
  fromSlug: string;
  fromRev?: number | undefined;
  title: string;
  body?: string | undefined;
}

export interface CreateProposalResult {
  number: number;
  status: 'open';
}

export interface AcceptProposalResult {
  number: number;
  status: 'accepted';
  rev: number;
}

export interface DeclineProposalResult {
  number: number;
  status: 'declined';
}
