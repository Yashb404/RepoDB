import { z } from 'zod';

export interface AuthConfig {
  clientId: string;
  clientSecret: string;
  appOrigin: string;
}

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

// Fail fast at startup if the environment is wrong, instead of failing on the first request.
const EnvSchema = z
  .object({
    MONGODB_URI: z.string().min(1, { error: 'MONGODB_URI is required' }),
    PORT: z.coerce.number().int().positive().default(3000),
    GITHUB_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    GITHUB_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    APP_ORIGIN: z.preprocess(emptyToUndefined, z.string().optional()),
  })
  .superRefine((data, ctx) => {
    const hasId = data.GITHUB_CLIENT_ID !== undefined;
    const hasSecret = data.GITHUB_CLIENT_SECRET !== undefined;
    if (hasId !== hasSecret) {
      ctx.addIssue({
        code: 'custom',
        path: ['GITHUB_CLIENT_ID'],
        message: 'GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must both be set or both unset',
      });
      return;
    }
    if (!hasId) return;

    if (data.APP_ORIGIN === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_ORIGIN'],
        message: 'APP_ORIGIN is required when GitHub OAuth is configured',
      });
      return;
    }

    const urlCheck = z.url().safeParse(data.APP_ORIGIN);
    if (!urlCheck.success) {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_ORIGIN'],
        message: 'APP_ORIGIN must be a valid URL',
      });
    }
  });

export interface Config {
  MONGODB_URI: string;
  PORT: number;
  auth: AuthConfig | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment: ${JSON.stringify(z.flattenError(result.error).fieldErrors)}`);
  }
  const { MONGODB_URI, PORT, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, APP_ORIGIN } = result.data;
  const auth =
    GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET && APP_ORIGIN
      ? {
          clientId: GITHUB_CLIENT_ID,
          clientSecret: GITHUB_CLIENT_SECRET,
          appOrigin: APP_ORIGIN.replace(/\/+$/, ''),
        }
      : null;

  return { MONGODB_URI, PORT, auth };
}
