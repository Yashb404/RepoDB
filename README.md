# RepoDB

[![CI](https://github.com/yashb404/repodb/actions/workflows/ci.yml/badge.svg)](https://github.com/yashb404/repodb/actions/workflows/ci.yml)

**Postgres sandboxes that run in your browser tab, with links you can share, fork and version like a GitHub repo.**

> Status: **M1 in progress.** M0 is deployed at https://repodb-tau.vercel.app; the in-tab runner, presets, and saving, opening, revising, forking and deleting blueprints all work end to end in the UI. This README is the build plan; sections marked _coming_ get filled in as each milestone lands.

---

## 1. Problem

- A SQL bug report is useless without the schema and seed data that trigger it. People paste a query into chat and the context is gone.
- Hosted SQL fiddles run your SQL on someone else's server, and their UX hasn't moved on in years: one text box, one result pane, no history, and no clean way to say "here's my fixed version, take a look".

## 2. What RepoDB does

You write **schema + seed + query** SQL, click **Run**, and a real PostgreSQL engine ([PGlite](https://pglite.dev), Postgres compiled to WASM) runs it **inside your tab**. When you want to share, you save it as a **blueprint** and get a link.

From there it works like a tiny GitHub for databases:

| GitHub idea | RepoDB equivalent |
|---|---|
| Repository | **Blueprint**: schema, seed and query SQL |
| Commit | **Revision**: an immutable snapshot with a message; `?rev=N` links are stable |
| Fork | **Fork**: copy any revision into your own blueprint and keep editing |
| Pull request | **Proposal**: send your fork back; the owner sees a diff and accepts or declines |
| Repo admin | **Owner token**: shown once, held by you, needed to save, accept or delete |

**Privacy, stated plainly:**
- **Execution is always local.** The server never runs SQL.
- **Clicking Save uploads your SQL text** to the server so the link works for others.
- **Local-only links** put the compressed SQL in the URL `#fragment`. Browsers don't send the fragment to servers, so nothing is uploaded.
- Saved blueprints **expire** (1h / 24h / 7d / 30d, max 30d) and the owner can **delete them at any time**. Deletion is a hard delete.

Collaboration is **asynchronous** (share → fork → propose → review). Real-time co-editing is out of scope.

## 3. Features and milestones

Each milestone ships on its own and is tested and deployed before the next one starts.

### M0: Skeleton
- [x] npm-workspaces monorepo, TypeScript strict, ESLint, Vitest, CI
- [x] Deployed to Vercel with a `/api/health` that pings MongoDB

### M1: Core (the product works end to end)
- [x] Run schema + seed + query in a fresh in-tab Postgres per run; see rows, timing or the exact Postgres error
- [x] 3 preset examples: JSONB filtering, window-function ranking, index vs seq scan with `EXPLAIN ANALYZE`
- [x] Save → shareable link + owner token (shown once), with expiry choice
- [x] Open a link (latest or `?rev=N`), view, run
- [x] Owner saves new immutable revisions
- [x] Anyone forks a revision into a new blueprint (records where it came from; survives deletion of the parent)
- [x] Owner deletes (hard delete of the blueprint and all revisions)
- [x] Secret scanner: blocks obvious credentials (AWS keys, private keys, credentialed URIs) before upload and warns on token-like strings

### M2: GitHub-style UX & optional accounts
- [x] Landing page (`/`), code-split from the PGlite workspace (`/new`) so `/` loads no Postgres WASM
- [x] Repo-style blueprint pages (`/b/:slug`): SQL, History, and Settings tabs
- [x] Revision history as a commit list with messages (`GET /api/blueprints/:slug/revisions`)
- [x] Compare any two revisions (line diff per SQL field at `/b/:slug/compare`)
- [x] Cancel a runaway query
- [x] Optional GitHub sign-in (PKCE S256 + `state`): edit/delete from any device, 90-day expiry, private `/me` dashboard, claim anonymous blueprints, regenerate owner keys, optional attribution, and account deletion
- [x] Strict production CSP verified end to end (blocks outbound `fetch` and inline scripts)

### M3: Proposals (merge, PR-style)
- [x] Fork owner opens a proposal back to the parent (`POST /api/blueprints/:slug/proposals`)
- [x] Parent owner sees a diff against the current head, then accepts (the proposal becomes a new revision) or declines
- [x] A warning shows when the parent has moved on since the fork

### M4: Extras (only if time allows)
- [x] Local-only links (`#fragment`, never uploaded, never auto-run)
- [x] Strict production CSP verified end to end (the page cannot make outbound requests)
- [ ] Burn-after-N-opens links
- [ ] Diff of the resulting database schemas, not just the SQL text

## 4. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI["pages/ + components/ + ui/<br/>(render-only, Tailwind)"]
    CORE["core/<br/>(actions, hooks, state)"]
    W[Web Worker<br/>PGlite / Postgres WASM]
    LS[(localStorage<br/>slug → owner key)]
    SC1[scanner<br/>pre-upload warning]
    UI --> CORE
    CORE -- run SQL --> W
    W -- rows / error / timing --> CORE
    CORE --- LS
    CORE --- SC1
  end
  subgraph Vercel
    STATIC[Static SPA<br/>CDN + CSP headers]
    API[Express API<br/>serverless function]
    SC2[scanner<br/>authoritative]
    API --- SC2
  end
  DB[(MongoDB<br/>blueprints · revisions<br/>users · sessions · ratelimits)]
  Browser -- HTML/JS/WASM --> STATIC
  CORE -- "JSON: SQL text only" --> API
  API --> DB
```

See [docs/FRONTEND.md](docs/FRONTEND.md) for the frontend architecture, core hooks/actions, and accessibility contract.

**Layout (npm workspaces):**

| Path | Responsibility |
|---|---|
| `packages/contract` | Shared wire types, field limits, expiry options, and route builders/patterns (`@repodb/contract`). Zero dependencies. |
| `packages/scanner` | Pure TS secret scanner, no dependencies. Used by the client (warn early) and the server (enforce). |
| `client/src/core/` | Headless client core: API client, plain async actions, React hooks, router, presets, and PGlite worker runner. |
| `server/` | Express API. `routes → controllers → services → models`, plus middleware (request id, helmet, body limit, rate limit, validation, CSRF, session, error handler). |
| `client/` | Vite + React + Tailwind. `core/` (logic), `ui/` (neutral blocks), `components/` & `pages/` (render-only). |
| `api/` | Thin Vercel entry that re-exports the Express app. |

**Key flows**

```mermaid
sequenceDiagram
  actor U as User
  participant C as Client
  participant A as API
  participant M as MongoDB
  U->>C: Save
  C->>C: scanner (warn only)
  C->>A: POST /api/blueprints {sql, title, expiry}
  A->>A: validate (Zod) + scanner (BLOCK → 422)
  A->>M: insert blueprint {slug, sha256(token), expiresAt}
  A->>M: insert revision 1
  A-->>C: 201 {slug, ownerToken, rev: 1}
  C->>C: store token in localStorage, show it once
```

```mermaid
sequenceDiagram
  participant A1 as Request A
  participant A2 as Request B
  participant M as MongoDB
  Note over A1,A2: two owners' tabs save at the same time
  A1->>M: find max rev → 4
  A2->>M: find max rev → 4
  A1->>M: insert rev 5 ✔
  A2->>M: insert rev 5 ✘ E11000 (unique blueprintId+rev)
  A2->>M: retry: find max rev → 5, insert rev 6 ✔
  A1->>M: $max latestRev 5
  A2->>M: $max latestRev 6
```

```mermaid
sequenceDiagram
  actor V as Visitor
  participant A as API
  participant M as MongoDB
  V->>A: POST /api/blueprints/:slug/forks {rev}
  A->>M: find live blueprint + revision
  A->>M: insert new blueprint {forkedFrom: {slug, rev}} + copy SQL as rev 1
  A->>M: $inc parent.forkCount
  A-->>V: 201 {slug, ownerToken}
  Note over V,M: The fork copies the SQL, so deleting the parent leaves it intact
```

## 5. Data model (MongoDB)

| Collection | Fields (abridged) | Indexes |
|---|---|---|
| `blueprints` | `slug`, `ownerTokenHash`, `ownerUserId`, `showAuthor`, `title`, `latestRev`, `forkCount`, `forkedFrom {slug, rev}`, `expiresAt`, `createdAt` | unique `slug`; partial `{ownerUserId, createdAt}`; TTL `expiresAt` |
| `revisions` | `blueprintId`, `rev`, `schemaSql`, `seedSql`, `querySql`, `message`, `warnings[{rule, line}]`, `expiresAt` | unique `{blueprintId, rev}`; TTL `expiresAt` |
| `users` | `githubId`, `login`, `name`, `avatarUrl`, `lastLoginAt`, `createdAt` | unique `githubId` |
| `sessions` | `tokenHash`, `userId`, `expiresAt`, `createdAt` | unique `tokenHash`; `userId`; TTL `expiresAt` |
| `proposals` | `parentId`, `number`, `fromSlug`, `fromRev`, `baseRev`, `title`, `body`, SQL snapshot, `status`, `acceptedRev`, `resolvedAt`, `expiresAt` | unique `{parentId, number}`; `{parentId, status, number}`; `{parentId, fromSlug, number}`; TTL `expiresAt` |
| `ratelimits` | `key` (limiter:ip:time-bucket), `count`, `resetAt` | unique `key`; TTL `resetAt` |

- **Expiry** is set at creation and never changes. Revisions and proposals copy it from their blueprint. MongoDB's TTL monitor deletes expired documents, but it can lag by about a minute, so **every read also filters `expiresAt > now`**.
- **Revisions are gap-free under concurrency:** read the max rev, insert rev+1 guarded by the unique index, and retry on duplicate key (with jitter and a bounded retry count). A counter incremented *before* the insert would leave permanent gaps whenever the insert fails afterwards.
- **Delete:** the blueprint goes first, so every child becomes unreachable at once; then its revisions and proposals.

## 6. API

All routes are under `/api`. The owner token goes in `Authorization: Bearer <token>`, never in the URL.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/blueprints` | – / session | Create (rev 1). Returns `slug` and `ownerToken` **once**. (`90d` requires session.) |
| GET | `/blueprints/:slug?rev=N` | – / session | Latest or a specific revision (`ownedByYou`, `author` when enabled) |
| PATCH | `/blueprints/:slug` | session owner | Toggle `showAuthor` attribution |
| GET | `/blueprints/:slug/revisions` | – | Revision history (metadata only, max 200) |
| POST | `/blueprints/:slug/revisions` | owner (key or session) | New immutable revision |
| POST | `/blueprints/:slug/forks` | – / session | Fork a revision into a new blueprint |
| POST | `/blueprints/:slug/claim` | session + Bearer key | Atomically link an anonymous blueprint to your account |
| POST | `/blueprints/:slug/key` | owner (key or session) | Regenerate owner key (invalidates old key immediately) |
| DELETE | `/blueprints/:slug` | owner (key or session) | Hard delete |
| POST | `/blueprints/:slug/proposals` | fork owner | Open a proposal (frozen SQL snapshot, max 50 open) |
| GET | `/blueprints/:slug/proposals` | parent owner / `?from=` fork owner | List proposals (metadata only, max 100) |
| GET | `/blueprints/:slug/proposals/:n` | parent owner / proposal fork owner | Proposal detail with SQL and `revisionsSinceBase` |
| POST | `/blueprints/:slug/proposals/:n/accept` · `/decline` | parent owner | Atomically resolve a proposal (`accept` appends a revision) |
| GET | `/auth/me` | – | `{ enabled, user }` |
| GET | `/auth/github/start?returnTo=` | – | 302 to GitHub OAuth with PKCE S256 and `state` |
| GET | `/auth/github/callback?code&state` | oauth cookie | Exchange code, upsert user, set session cookie |
| POST | `/auth/logout` | session | Delete session and clear cookie (204) |
| GET | `/me/blueprints` | session | Caller's live blueprints, newest first, max 100 |
| DELETE | `/me` | session | Delete user + all sessions, unlink blueprints (keys keep working) |

There is deliberately **no list, search or "recent" endpoint**.

**Error shape (every error):** `{ "error": { "code", "message", "details?", "requestId" } }`

| Code | HTTP | When |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Bad body, params or query, including a field over its length limit |
| `UNAUTHORIZED` | 401 | Missing owner token |
| `FORBIDDEN` | 403 | Wrong owner token |
| `NOT_FOUND` | 404 | Unknown, expired **or** deleted (same response for all three) |
| `CONFLICT` | 409 | Revision allocation retries exhausted; proposal already resolved |
| `PAYLOAD_TOO_LARGE` | 413 | Request body over 128 KB |
| `SECRET_DETECTED` | 422 | Scanner BLOCK rule matched (rule names and line numbers only, never the secret) |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL` | 500 | Anything unexpected (no stack traces in responses) |

**Limits:** body 128 KB; schema 32 KB, seed 64 KB, query 16 KB; message 200 chars; title 100 chars; 200 revisions per blueprint. Writes 30 per 10 min per IP; reads 300 per 10 min per IP.

## 7. Security design

**Capability model + optional GitHub accounts.** The 21-character random slug (nanoid) grants **read**. A 32-byte random owner key grants **write/delete** (only its SHA-256 hash is stored, compared with `crypto.timingSafeEqual`). Signing in with GitHub adds account ownership on top:

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as RepoDB API
  participant G as GitHub
  B->>S: GET /api/auth/github/start?returnTo=...
  S-->>B: 302 authorize (state, PKCE S256) + HttpOnly oauth cookie
  B->>G: Approve
  G-->>B: 302 /api/auth/github/callback?code&state
  B->>S: GET callback (oauth cookie)
  S->>G: POST /login/oauth/access_token (code_verifier, client_secret)
  S->>G: GET /user (Bearer access_token)
  Note over S: Upsert user by numeric githubId; discard access_token; store sha256(session)
  S-->>B: 302 returnTo + HttpOnly session cookie (14d fixed)
```

- **Least privilege:** requests zero OAuth scopes (public profile only) and discards the GitHub access token immediately.
- **Cookies:** `HttpOnly`, `SameSite=Lax`, `Path=/`, plus `Secure` and `__Host-` prefix on HTTPS (`*.vercel.app` is on the Public Suffix List).
- **Two-layer CSRF:** `SameSite=Lax` cookies plus `middleware/sameOrigin.ts` checking `Origin === APP_ORIGIN` (or `Sec-Fetch-Site: same-origin` when `Origin` is absent) on unsafe methods carrying the session cookie.
- **Open-redirect protection:** `returnTo` is validated against a strict path allow-list (`isSafeReturnPath`) on both `start` and `callback`.
- **Attribution & key regeneration:** `showAuthor` is off by default; owner keys can be regenerated at any time (old key fails immediately).
- **Proposals:** Private to the parent owner and the proposing fork's owner; store a frozen SQL copy (surviving fork edits/deletion); and `accept` atomically flips `status: 'open' → 'accepted'` before appending the parent revision (reverting to `'open'` if revision allocation fails).

```mermaid
sequenceDiagram
  participant F as Fork Owner
  participant P1 as Parent Owner A
  participant P2 as Parent Owner B
  participant API as RepoDB API
  participant DB as MongoDB
  F->>API: POST /proposals {fromSlug, title}
  API->>DB: insert frozen SQL copy (unique parentId+number)
  par Concurrent accepts
    P1->>API: POST /proposals/1/accept
    P2->>API: POST /proposals/1/accept
  end
  API->>DB: findOneAndUpdate {number:1, status:'open'} -> 'accepted'
  DB-->>P1: matched ✔ -> appendRevision()
  DB-->>P2: null ✘ -> 409 CONFLICT
```

| Threat | Mitigation |
|---|---|
| NoSQL operator injection (`{"$gt": ""}` in slug, token or rev) | Zod validates every input as a strict string, enum or number before Mongoose; objects are rejected; Mongoose `sanitizeFilter` on |
| Running attacker SQL on the server | The server never executes SQL; it stores text |
| XSS via SQL text or result cells | Everything is rendered as escaped text, with no `dangerouslySetInnerHTML`; strict production CSP |
| Huge result freezes the tab | Displayed rows and cell lengths are capped |
| Link enumeration | Unguessable slugs, no listing endpoints, identical 404 for unknown/expired/deleted |
| Token leakage | Never logged (pino redaction), never returned after creation, never stored in plaintext, never in URLs; `Referrer-Policy: no-referrer` because slugs live in URLs |
| Accidental credential upload | Shared scanner: BLOCK → 422 with no override, WARN → saved with warnings; regexes reviewed for catastrophic backtracking |
| Abuse / DoS | Body and field limits, MongoDB-backed rate limits (they work across serverless instances), bounded queries |
| Decompression bomb in local-only links | Streaming decompression aborted at a fixed size; malformed input handled; never auto-run |
| Clickjacking, sniffing, cross-origin calls | helmet defaults, `nosniff`, `frame-ancestors 'none'`, same-origin API (no CORS) |
| Supply chain | Lockfile committed, PGlite pinned to an exact version, `npm audit` in CI, `.env.example` only |

**Production CSP:** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' data: https://avatars.githubusercontent.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://github.com;`. `'unsafe-inline'` styles are an accepted trade-off: CodeMirror injects styles at runtime, and statically served HTML cannot carry per-request nonces. PGlite runs all presets with zero CSP violations without `'unsafe-eval'` or `worker-src blob:`.

## 8. Testing strategy

No mocks of the database or of Postgres: integration tests use a real `mongod` (mongodb-memory-server) and golden tests use real PGlite in Node.

| Layer | What | Tools |
|---|---|---|
| Unit | Scanner true/false positives, false-positive rate on realistic seed data (UUIDs, hashes), regex timing on adversarial input; slug/token generation; Zod schemas; fragment encode/decode round trip (property-based) | Vitest, fast-check |
| Integration | Every endpoint's success path and every error code; index options (unique, TTL) asserted; read-time expiry with a past `expiresAt`; hard delete leaves zero orphans; fork survives parent deletion; non-owner gets 403 | Vitest, Supertest, mongodb-memory-server |
| Concurrency | 20 parallel revision saves → revs 1..20, no gaps, no 500s; forced slug collision → retry succeeds | same |
| Security | NoSQL injection payloads, 413, 429, no list endpoint, no tokens or secrets in responses or logs | same |
| Golden | Preset blueprints executed in Node PGlite with exact expected output; covers every Postgres feature this README claims | Vitest, PGlite |
| E2E smoke | Run a preset → save → open in a second browser context → fork → delete → 404; CSP blocks outbound fetch in the production build | Playwright |

See the [traceability matrix](docs/TRACEABILITY.md) (verified automatically by `npm test`) and the [mutation-check table](docs/DESIGN.md#mutation-checks-deliberate-breaks--the-test-that-must-fail).

### Manual real-GitHub smoke checklist
1. **Local (`npm run dev`, dev OAuth app):** sign in, save with 90-day expiry, open `/me`, toggle attribution and regenerate key in Settings, sign out, test Cancel on GitHub.
2. **Production (prod OAuth app):** repeat the same steps.
3. **DevTools check:** verify session cookie has `HttpOnly`, `SameSite=Lax`, `Path=/`, and (`Secure` + `__Host-repodb_session` in production).

## 9. Tech stack

| Tech | Why |
|---|---|
| TypeScript (strict) | One language across client, server and the shared scanner; Zod schemas double as types |
| React + Vite | Standard SPA tooling, fast dev server, native Web Worker and WASM support |
| Tailwind CSS v4 | A consistent, polished UI quickly, without a component library |
| CodeMirror 6 | Real SQL editor (highlighting, keyboard handling) that is small enough to ship |
| PGlite | Real Postgres in WASM, in the browser and in Node, so the same engine runs in the UI and in tests |
| `diff` | Line diffs for revision comparison and proposals |
| Express 5 | Minimal HTTP layer; async errors reach the error handler without wrappers |
| MongoDB + Mongoose | Document storage for SQL snapshots; TTL indexes give real expiry |
| Zod | Strict runtime validation at the boundary (also blocks operator injection) |
| nanoid | Short, URL-safe, cryptographically random slugs |
| helmet | Secure HTTP headers with sensible defaults |
| Own rate-limit middleware (~40 lines) | Per-IP limits counted in MongoDB, so every serverless instance shares one count; no extra dependency |
| pino | Structured logs with field redaction for tokens and SQL |
| Vitest, Supertest, mongodb-memory-server, Playwright, fast-check | Unit, HTTP, real-DB integration, browser E2E, property-based tests |
| Vercel + MongoDB Atlas | Hosting: static SPA + Express as a serverless function, same origin |

## 10. Setup and run

Needs Node 22.12+ and Docker (for a local MongoDB). Any MongoDB works: set `MONGODB_URI` in `.env`.

```bash
docker compose up -d        # local MongoDB on 127.0.0.1:27017
cp .env.example .env        # optional: fill GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, APP_ORIGIN for sign-in
npm install
npm run dev                 # web app on http://localhost:5173, API on :3000 (Vite proxies /api)
```

Tests:

```bash
npm test                    # unit, integration (real mongod via mongodb-memory-server), golden (real PGlite)
npx playwright install chromium
npm run test:e2e            # browser tests against the production build and a real API + mongod
```

## 11. Known limitations (initial)

- **PGlite is single-connection.** Concurrency, locking and isolation bugs cannot be reproduced.
- Not every Postgres extension is available in PGlite.
- **The scanner is a guardrail, not DLP.** It catches obvious credential patterns and will miss others.
- **Holding the link means read access**, and **losing the owner token means losing ownership**. There is no recovery.
- Owner tokens live in `localStorage`, so an XSS bug could steal them. Mitigated by CSP and text-only rendering, but not eliminated.
- Proposals replace the parent's SQL with the fork's version on accept. There is no automatic 3-way merge.
- **Rate limits use fixed windows**, so a client can burst up to twice the limit across a window boundary. Counting a request costs one database write, including reads.
- Fork lists are not shown (only a count), because a fork's slug is its read access.
- **GitHub sign-in does not work on Vercel preview deployments**, because preview URLs change per deploy and the OAuth callback URL is fixed to `APP_ORIGIN`.
- **Sessions are fixed at 14 days**, not sliding.
- **Signing out on one device does not end other sessions**; only deleting the account (`DELETE /api/me`) ends all sessions.
- **An owner key shown once cannot be recovered**, only regenerated from Settings (which immediately invalidates the previous key).
- **Long local-only links (> 8,000 characters)** may be truncated by chat apps or older proxies; the UI warns when a generated link exceeds 8,000 characters and suggests saving to the server instead.

## 12. Related work

- **Aiven's PostgreSQL playground** runs Postgres in the browser via WASM and states that it has no shareable session links.
- **database.build** (Supabase) is an in-browser PGlite sandbox with AI assistance. Its "Live Share" proxies `psql` to a live open tab and lasts only while that tab is open.
- I found no in-browser Postgres tool that combines persistent, expiring, revocable share links with fork and revision history.
