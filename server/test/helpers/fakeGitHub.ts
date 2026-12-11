import { createHash, randomBytes } from 'node:crypto';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface FakeGitHubUser {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
}

export interface RecordedRequest {
  method: string;
  path: string;
  headers: http.IncomingHttpHeaders;
  body?: string;
}

export interface FakeGitHubOptions {
  clientId?: string;
  clientSecret?: string;
  users?: FakeGitHubUser[];
  port?: number;
}

interface PendingCode {
  user: FakeGitHubUser;
  challenge: string;
  redirectUri: string;
  used: boolean;
}

const DEFAULT_USERS: FakeGitHubUser[] = [
  { id: 1001, login: 'alice', name: 'Alice', avatar_url: 'https://avatars.githubusercontent.com/u/1001?v=4' },
  { id: 1002, login: 'bob', name: 'Bob', avatar_url: 'https://avatars.githubusercontent.com/u/1002?v=4' },
];

function sha256Base64Url(input: string): string {
  return createHash('sha256').update(input).digest('base64url');
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

export async function startFakeGitHub(options: FakeGitHubOptions = {}) {
  const expectedClientId = options.clientId;
  const expectedClientSecret = options.clientSecret;
  const users = options.users ?? DEFAULT_USERS;

  const codes = new Map<string, PendingCode>();
  const tokens = new Map<string, FakeGitHubUser>();
  const requests: RecordedRequest[] = [];

  let nextTokenError = false;
  let nextUserStatus: number | null = null;
  let nextUserBody: unknown = undefined;
  let nextDelayMs = 0;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = req.method ?? 'GET';

    if (nextDelayMs > 0) {
      const ms = nextDelayMs;
      nextDelayMs = 0;
      await new Promise((r) => setTimeout(r, ms));
    }

    if (method === 'GET' && url.pathname === '/login/oauth/authorize') {
      requests.push({ method, path: url.pathname + url.search, headers: req.headers });
      const clientId = url.searchParams.get('client_id');
      const redirectUri = url.searchParams.get('redirect_uri');
      const state = url.searchParams.get('state');
      const challenge = url.searchParams.get('code_challenge');
      const challengeMethod = url.searchParams.get('code_challenge_method');

      if (!clientId || !redirectUri || !state || !challenge || challengeMethod !== 'S256') {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('Missing or invalid OAuth authorize parameters');
        return;
      }
      if (expectedClientId && clientId !== expectedClientId) {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('Unknown client_id');
        return;
      }

      const links = users
        .map((u) => {
          const approveUrl = new URL('/login/oauth/approve', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
          approveUrl.searchParams.set('login', u.login);
          approveUrl.searchParams.set('redirect_uri', redirectUri);
          approveUrl.searchParams.set('state', state);
          approveUrl.searchParams.set('challenge', challenge);
          return `<a href="${approveUrl.pathname + approveUrl.search}">Continue as ${u.login}</a>`;
        })
        .join('<br/>');

      const cancelUrl = new URL(redirectUri);
      cancelUrl.searchParams.set('error', 'access_denied');
      cancelUrl.searchParams.set('state', state);

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<!doctype html><html><body><h1>Fake GitHub</h1>${links}<br/><a href="${cancelUrl.toString()}">Cancel</a></body></html>`,
      );
      return;
    }

    if (method === 'GET' && url.pathname === '/login/oauth/approve') {
      const login = url.searchParams.get('login');
      const redirectUri = url.searchParams.get('redirect_uri');
      const state = url.searchParams.get('state');
      const challenge = url.searchParams.get('challenge');
      const user = users.find((u) => u.login === login);
      if (!user || !redirectUri || !state || !challenge) {
        res.writeHead(400, { 'Content-Type': 'text/plain' });
        res.end('Bad approve request');
        return;
      }
      const code = randomBytes(16).toString('hex');
      codes.set(code, { user, challenge, redirectUri, used: false });
      const target = new URL(redirectUri);
      target.searchParams.set('code', code);
      target.searchParams.set('state', state);
      res.writeHead(302, { Location: target.toString() });
      res.end();
      return;
    }

    if (method === 'POST' && url.pathname === '/login/oauth/access_token') {
      const body = await readBody(req);
      requests.push({ method, path: url.pathname, headers: req.headers, body });

      if (nextTokenError) {
        nextTokenError = false;
        sendJson(res, 200, { error: 'bad_verification_code', error_description: 'Forced failure' });
        return;
      }

      const params = new URLSearchParams(body);
      const clientId = params.get('client_id');
      const clientSecret = params.get('client_secret');
      const code = params.get('code');
      const redirectUri = params.get('redirect_uri');
      const verifier = params.get('code_verifier');

      const pending = code ? codes.get(code) : undefined;
      if (
        !pending ||
        pending.used ||
        (expectedClientId && clientId !== expectedClientId) ||
        (expectedClientSecret && clientSecret !== expectedClientSecret) ||
        !verifier ||
        sha256Base64Url(verifier) !== pending.challenge ||
        redirectUri !== pending.redirectUri
      ) {
        sendJson(res, 200, { error: 'bad_verification_code' });
        return;
      }

      pending.used = true;
      const accessToken = `gho_${randomBytes(16).toString('hex')}`;
      tokens.set(accessToken, pending.user);
      sendJson(res, 200, { access_token: accessToken, token_type: 'bearer', scope: '' });
      return;
    }

    if (method === 'GET' && url.pathname === '/user') {
      requests.push({ method, path: url.pathname, headers: req.headers });

      if (nextUserStatus !== null) {
        const status = nextUserStatus;
        nextUserStatus = null;
        sendJson(res, status, { message: 'Forced error' });
        return;
      }

      if (nextUserBody !== undefined) {
        const custom = nextUserBody;
        nextUserBody = undefined;
        sendJson(res, 200, custom);
        return;
      }

      const auth = req.headers.authorization;
      const token = auth?.startsWith('Bearer ') ? auth.slice(7) : '';
      const user = tokens.get(token);
      if (!user) {
        sendJson(res, 401, { message: 'Bad credentials' });
        return;
      }
      sendJson(res, 200, user);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    authorizeUrl: `${baseUrl}/login/oauth/authorize`,
    tokenUrl: `${baseUrl}/login/oauth/access_token`,
    apiUrl: baseUrl,
    requests,
    setUsers(next: FakeGitHubUser[]) {
      users.splice(0, users.length, ...next);
    },
    issueCode(user: FakeGitHubUser, challenge: string, redirectUri: string) {
      const code = randomBytes(16).toString('hex');
      codes.set(code, { user, challenge, redirectUri, used: false });
      return code;
    },
    failNextToken() {
      nextTokenError = true;
    },
    failNextUser(status = 500) {
      nextUserStatus = status;
    },
    setNextUserBody(body: unknown) {
      nextUserBody = body;
    },
    delayNext(ms: number) {
      nextDelayMs = ms;
    },
    clearRequests() {
      requests.length = 0;
    },
    async close() {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    },
  };
}
