import { z } from 'zod';

// Fail fast at startup if the environment is wrong, instead of failing on the first request.
const EnvSchema = z.object({
  MONGODB_URI: z.string().min(1, { error: 'MONGODB_URI is required' }),
  PORT: z.coerce.number().int().positive().default(3000),
});

export type Config = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment: ${JSON.stringify(z.flattenError(result.error).fieldErrors)}`);
  }
  return result.data;
}
