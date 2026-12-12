import { pino, type Logger } from 'pino';

// Paths that must never reach the logs: owner tokens and user SQL.
// pino-http logs request headers, not bodies, but we redact body fields too in case a body is ever logged.
export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'res.headers.location',
  '*.ownerToken',
  '*.schemaSql',
  '*.seedSql',
  '*.querySql',
  '*.slugs',
];

export function createLogger(): Logger {
  return pino({ level: process.env.LOG_LEVEL ?? 'info', redact: REDACT_PATHS });
}
