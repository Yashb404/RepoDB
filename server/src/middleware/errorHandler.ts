import type { ErrorRequestHandler } from 'express';
import type { Logger } from 'pino';
import { AppError, type ErrorCode } from '../errors.js';

interface BodyParserError {
  type: string;
}

function isBodyParserError(err: unknown): err is BodyParserError {
  return typeof err === 'object' && err !== null && typeof (err as { type?: unknown }).type === 'string';
}

// Converts anything thrown into the single error shape: {error: {code, message, details?, requestId}}.
function toAppError(err: unknown): AppError | null {
  if (err instanceof AppError) return err;
  if (isBodyParserError(err)) {
    if (err.type === 'entity.too.large') return new AppError('PAYLOAD_TOO_LARGE', 'Request body is too large');
    if (err.type === 'entity.parse.failed') return new AppError('VALIDATION_ERROR', 'Malformed JSON body');
  }
  return null; // unexpected
}

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) return next(err);

    const requestId = res.locals.requestId as string;
    const appError = toAppError(err);

    if (!appError) {
      // Log the real error for us; send the client nothing about it.
      logger.error({ err, requestId }, 'unhandled error');
    }

    const code: ErrorCode = appError?.code ?? 'INTERNAL';
    const message = appError?.message ?? 'Internal server error';
    const body: { code: ErrorCode; message: string; details?: unknown; requestId: string } = { code, message, requestId };
    if (appError?.details !== undefined) body.details = appError.details;

    res.status(appError?.status ?? 500).json({ error: body });
  };
}
