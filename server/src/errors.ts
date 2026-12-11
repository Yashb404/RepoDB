import type { ErrorCode } from '@repodb/contract';

export type { ErrorCode };

// The complete catalogue of error codes the API can return, with their HTTP status.
export const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  SECRET_DETECTED: 422,
  RATE_LIMITED: 429,
  INTERNAL: 500,
} as const satisfies Record<ErrorCode, number>;

/** An expected, client-facing error. Anything else that is thrown becomes a 500. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }

  get status(): number {
    return ERROR_STATUS[this.code];
  }
}

/** One shared 404 for unknown, malformed, expired and deleted resources, so they are indistinguishable. */
export function notFound(): AppError {
  return new AppError('NOT_FOUND', 'Not found');
}
