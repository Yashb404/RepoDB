import { z } from 'zod';
import { AppError } from '../errors.js';

/** Parse untrusted input or throw a 400 with Zod's per-field messages (which never echo the input). */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError('VALIDATION_ERROR', 'Invalid request', z.flattenError(result.error));
  }
  return result.data;
}
