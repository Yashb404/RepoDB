import { z } from 'zod';

export const DEFAULT_GITHUB_URLS = {
  authorizeUrl: 'https://github.com/login/oauth/authorize',
  tokenUrl: 'https://github.com/login/oauth/access_token',
  apiUrl: 'https://api.github.com',
} as const;

export class GitHubError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubError';
  }
}

const TokenSuccessSchema = z.object({
  access_token: z.string().min(1),
});

const GitHubUserSchema = z.object({
  id: z.number().int(),
  login: z.string().min(1),
  name: z.string().nullable(),
  avatar_url: z.string(),
});

export type GitHubUser = z.infer<typeof GitHubUserSchema>;

export interface GitHubClientOptions {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  tokenUrl?: string;
  apiUrl?: string;
  timeoutMs?: number;
}

export function createGitHubClient(options: GitHubClientOptions) {
  const tokenUrl = options.tokenUrl ?? DEFAULT_GITHUB_URLS.tokenUrl;
  const apiUrl = options.apiUrl ?? DEFAULT_GITHUB_URLS.apiUrl;
  const timeoutMs = options.timeoutMs ?? 5000;

  async function exchangeCode({ code, verifier }: { code: string; verifier: string }): Promise<string> {
    const body = new URLSearchParams({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      code,
      redirect_uri: options.redirectUri,
      code_verifier: verifier,
    });

    let res: Response;
    try {
      res = await fetch(tokenUrl, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new GitHubError(`GitHub token request failed: ${err instanceof Error ? err.message : 'unknown'}`);
    }

    if (!res.ok) throw new GitHubError(`GitHub token HTTP ${res.status}`);

    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    // GitHub returns HTTP 200 even on failure, with {error, error_description} in the body.
    if (!json || typeof json.error === 'string') {
      throw new GitHubError(`GitHub token error: ${typeof json?.error === 'string' ? json.error : 'invalid JSON'}`);
    }

    const parsed = TokenSuccessSchema.safeParse(json);
    if (!parsed.success) throw new GitHubError('GitHub token response missing access_token');
    return parsed.data.access_token;
  }

  async function fetchUser(accessToken: string): Promise<GitHubUser> {
    let res: Response;
    try {
      res = await fetch(`${apiUrl}/user`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'RepoDB',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new GitHubError(`GitHub user request failed: ${err instanceof Error ? err.message : 'unknown'}`);
    }

    if (!res.ok) throw new GitHubError(`GitHub user HTTP ${res.status}`);

    const json: unknown = await res.json().catch(() => null);
    const parsed = GitHubUserSchema.safeParse(json);
    if (!parsed.success) throw new GitHubError('GitHub user response failed validation');
    return parsed.data;
  }

  return { exchangeCode, fetchUser };
}
