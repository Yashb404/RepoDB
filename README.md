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
- **Local-only links** (planned) put the compressed SQL in the URL `#fragment`. Browsers don't send the fragment to servers, so nothing is uploaded.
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

### M2: GitHub-style UX
- [x] Repo-style header: title, slug, "forked from", fork count
- [ ] Revision history as a commit list with messages
- [ ] Side-by-side diff between any two revisions
- [ ] "My blueprints" page, kept in your browser only (no accounts)
- [x] Cancel a runaway query

### M3: Proposals (merge, PR-style)
- [ ] Fork owner opens a proposal back to the parent
- [ ] Parent owner sees a diff against the current head, then accepts (the proposal becomes a new revision) or declines
- [ ] A warning shows when the parent has moved on since the fork

### M4: Extras (only if time allows)
- [ ] Local-only links (`#fragment`, never uploaded, never auto-run)
- [ ] Strict production CSP verified end to end (the page cannot make outbound requests)
- [ ] Burn-after-N-opens links
- [ ] Diff of the resulting database schemas, not just the SQL text

## 4. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React UI<br/>CodeMirror editor]
    W[Web Worker<br/>PGlite / Postgres WASM]
    LS[(localStorage<br/>slug → owner token)]
    SC1[scanner<br/>pre-upload warning]
    UI -- run SQL --> W
    W -- rows / error / timing --> UI
    UI --- LS
    UI --- SC1
  end
  subgraph Vercel
    STATIC[Static SPA<br/>CDN + CSP headers]
    API[Express API<br/>serverless function]
    SC2[scanner<br/>authoritative]
    API --- SC2
  end
  DB[(MongoDB<br/>blueprints · revisions<br/>proposals · ratelimits)]
  Browser -- HTML/JS/WASM --> STATIC
  UI -- "JSON: SQL text only" --> API
  API --> DB
```

**Layout (npm workspaces):**

| Path | Responsibility |
|---|---|
| `packages/scanner` | Pure TS secret scanner, no dependencies. Used by the client (warn early) and the server (enforce). |
| `client/src/presets.ts` | Preset blueprints. Feed the UI **and** the Node golden tests (`client/test/golden.test.ts`), which run them through the same runner code as the browser, so a preset that doesn't work fails CI. |
| `server/` | Express API. `routes → controllers → services → models`, plus middleware (request id, helmet, body limit, rate limit, validation, error handler). |
| `client/` | Vite + React + Tailwind. Editor, runner Worker, results grid, blueprint/revision/fork/proposal views. |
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
| `blueprints` | `slug`, `ownerTokenHash`, `title`, `latestRev`, `forkCount`, `forkedFrom {slug, rev}`, `expiresAt`, `createdAt` | unique `slug`; TTL `expiresAt` |
| `revisions` | `blueprintId`, `rev`, `schemaSql`, `seedSql`, `querySql`, `message`, `warnings[{rule, line}]`, `expiresAt` | unique `{blueprintId, rev}`; TTL `expiresAt` |
| `proposals` | `parentBlueprintId`, `number`, `fromSlug`, `fromRev`, `baseRev`, `title`, SQL snapshot, `status`, `expiresAt` | unique `{parentBlueprintId, number}`; TTL `expiresAt` |
| `ratelimits` | `key` (limiter:ip:time-bucket), `count`, `resetAt` | unique `key`; TTL `resetAt` |

- **Expiry** is set at creation and never changes. Revisions and proposals copy it from their blueprint. MongoDB's TTL monitor deletes expired documents, but it can lag by about a minute, so **every read also filters `expiresAt > now`**.
- **Revisions are gap-free under concurrency:** read the max rev, insert rev+1 guarded by the unique index, and retry on duplicate key (with jitter and a bounded retry count). A counter incremented *before* the insert would leave permanent gaps whenever the insert fails afterwards.
- **Delete:** the blueprint goes first, so every child becomes unreachable at once; then its revisions and proposals.

## 6. API

All routes are under `/api`. The owner token goes in `Authorization: Bearer <token>`, never in the URL.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/blueprints` | – | Create (rev 1). Returns `slug` and `ownerToken` **once**. |
| GET | `/blueprints/:slug?rev=N` | – | Latest or a specific revision |
| GET | `/blueprints/:slug/revisions` | – | Revision history (metadata only, max 200) |
| POST | `/blueprints/:slug/revisions` | owner | New immutable revision |
| POST | `/blueprints/:slug/forks` | – | Fork a revision into a new blueprint |
| DELETE | `/blueprints/:slug` | owner | Hard delete |
| POST | `/blueprints/:slug/proposals` | fork owner | Open a proposal (M3) |
| GET | `/blueprints/:slug/proposals` | owner | List proposals (M3) |
| POST | `/blueprints/:slug/proposals/:n/accept` · `/decline` | owner | Resolve a proposal (M3) |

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

**Capability model, no accounts.** The 21-character random slug (nanoid) grants **read**. A 32-byte random owner token grants **write/delete**. The server stores only the token's SHA-256 and compares hashes with `crypto.timingSafeEqual`. Losing the token means losing ownership, by design.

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

**Production CSP (planned):** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`. `'unsafe-inline'` styles are an accepted trade-off: the code editor injects styles at runtime, and statically served HTML cannot carry per-request nonces.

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

A story-to-test traceability matrix and measured numbers (PGlite cold start vs `docker run postgres`, scanner false-positive rate, concurrency results) will be added here as they are produced. _coming_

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
cp .env.example .env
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
- **The database accepts connections from any IP** (`0.0.0.0/0`), because serverless functions have no fixed outbound IPs on the free hosting tier. Access depends on the database credentials, which belong to a least-privilege user (`readWrite` on one database only), and connections use TLS.

## 12. Related work

- **Aiven's PostgreSQL playground** runs Postgres in the browser via WASM and states that it has no shareable session links.
- **database.build** (Supabase) is an in-browser PGlite sandbox with AI assistance. Its "Live Share" proxies `psql` to a live open tab and lasts only while that tab is open.
- I found no in-browser Postgres tool that combines persistent, expiring, revocable share links with fork and revision history.
