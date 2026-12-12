# RepoDB

[![CI](https://github.com/yashb404/repodb/actions/workflows/ci.yml/badge.svg)](https://github.com/yashb404/repodb/actions/workflows/ci.yml)

**Real Postgres in your browser tab, shared like a GitHub repo.** Write a schema, seed it, query it, then share the SQL as a link that others can run, fork, and send back as a proposal.

**Live:** https://repodb-tau.vercel.app

![RepoDB playground](docs/screenshots/dark-playground.png)

**Contents:** [Features](#2-features) · [Technologies](#3-technologies) · [Architecture](#4-architecture) · [Setup](#5-setup-and-installation) · [Run](#6-run) · [Screenshots](#7-screenshots-and-demo) · [AI development](#8-ai-development-experience) · [AI tasks](#9-tasks-where-the-ai-tool-was-used) · [Security](#security-design) · [Testing](#testing-strategy) · [Measured numbers](#measured-numbers) · [Known limitations](#known-limitations) · [Related work](#related-work)

---

## 1. Name and description

**RepoDB.** A SQL bug report is useless without the schema and seed data that trigger it, and hosted SQL fiddles run your SQL on someone else's server.

RepoDB runs a real PostgreSQL engine ([PGlite](https://pglite.dev), Postgres compiled to WebAssembly) **inside the browser tab**. The Express + MongoDB backend stores only SQL text, revisions, expiry and ownership. **It never executes SQL.**

| GitHub idea | RepoDB equivalent |
|---|---|
| Repository | **Blueprint**: `schema.sql`, `seed.sql`, `query.sql` |
| Commit | **Revision**: an immutable snapshot with a message; `?rev=N` links never change |
| Fork | **Fork**: copy any revision into your own blueprint and keep editing |
| Pull request | **Proposal**: send your fork back; the owner reviews a diff and accepts or declines |
| Repo admin | **Owner key** (shown once) or a **GitHub account**, needed to save, accept or delete |

**Privacy, stated plainly:**
- **Running SQL is always local.**
- **Save uploads your SQL text**, so the link works for others.
- **Local-only links** put compressed SQL in the URL `#fragment`, which browsers never send to a server.
- Every saved blueprint **expires** (1 h to 30 days, or 90 days when signed in), and its owner can hard-delete it at any time.

Collaboration is **asynchronous**: share, fork, propose, review. There is no real-time co-editing.

## 2. Features

**Run**
- [x] Schema + seed + query in a fresh Postgres per run, with every result set, timing per file, or the exact Postgres error with its line and SQLSTATE
- [x] Schema browser (`Tables` in the workbench): inspects tables, columns, primary keys, nullability, and indexes in the `public` schema right after `seed`
- [x] Export results as RFC 4180 CSV (copy/download) or GitHub Markdown tables; restore any of the last 10 runs from in-memory **Run history**
- [x] Format active PostgreSQL SQL file (`Format` or `Shift+Alt+F`), download/import multi-section `.sql` files, and copy an **Open in RepoDB** badge snippet in Settings
- [x] Stop a runaway query: the Web Worker hosting Postgres is terminated
- [x] Three examples: JSONB filtering, window-function ranking, index vs sequential scan with `EXPLAIN ANALYZE`
- [x] Secret scanner: blocks AWS keys, private keys and credentialed connection strings before upload (server enforces it too), and warns on token-like strings

**Share**
- [x] Save to a link plus an owner key shown once, with a choice of expiry
- [x] Open any revision (`?rev=N`), run it, fork it (with unsaved edits)
- [x] Owners save new immutable revisions; history is a commit list
- [x] Compare any two revisions as a GitHub-style diff
- [x] Proposals: a fork owner proposes changes back; the parent owner sees the diff against the current head, with a warning when the parent has moved on, and accepts (a new revision) or declines
- [x] Hard delete of a blueprint, its revisions and its proposals
- [x] Local-only links: SQL in the `#fragment`, never uploaded, never run automatically

**Accounts & Workspace**
- [x] GitHub sign-in (OAuth with PKCE and `state`, zero scopes)
- [x] Unified Dashboard (`/me`) for signed-in and signed-out users: batch browser-key lookup, live stats & weekly deltas, expiry progress bars, category filters (`All · Forks · Has proposals · Expiring`), Open a link dialog, per-browser pins, getting-started checklist, row actions, and a signed-in **Recent activity** feed
- [x] App sidebar with blueprint search, pinned and recently viewed blueprints, a `Proposals` inbox badge, Help, and theme controls
- [x] Local profile at `/settings` (`Guest session`) for managing saved keys, exporting/restoring a JSON backup file, preferences, and resetting browser storage
- [x] Playground start screen with blank, example, SQL import, and share-link choices; IDE-style three-file workspace
- [x] Eight-step How it works tutorial, with a one-time first-visit prompt
- [x] Claim anonymous browser saves in one click, regenerate owner keys, optional attribution, 90-day links, account deletion

**Interface**
- [x] Light and dark themes (or follow the system), WCAG 2.1 AA contrast and keyboard focus management across all pages
- [x] Unified toast confirmations, `aria-busy` skeleton loaders, intent-based Postgres preload on playground hover/focus, and a keyboard shortcuts dialog (`?`, `Alt+1/2/3`, `Shift+Alt+F`, Ctrl/⌘ + Enter)
- [x] Separate public pages (home, how it works, security) that never load Postgres on initial paint

## 3. Technologies

| Tech | Why |
|---|---|
| TypeScript (strict) | One language across client, server and the shared scanner; Zod schemas double as types |
| React + Vite | Standard SPA tooling, fast dev server, native Web Worker and WASM support |
| Tailwind CSS v4 | A consistent, polished UI quickly, without a component library |
| CodeMirror 6 | Real SQL editor (highlighting, keyboard handling) that is small enough to ship |
| `sql-formatter` | Formatting SQL with the PostgreSQL dialect (lazy-loaded on demand) |
| PGlite | Real Postgres in WASM, in the browser and in Node, so the same engine runs in the UI and in tests |
| `diff` | Line diffs for revision comparison and proposals |
| Express 5 | Minimal HTTP layer; async errors reach the error handler without wrappers |
| MongoDB + Mongoose | Document storage for SQL snapshots; TTL indexes give real expiry |
| Zod | Strict runtime validation at the boundary (also blocks operator injection) |
| nanoid | Short, URL-safe, cryptographically random slugs |
| helmet | Secure HTTP headers with sensible defaults |
| Own rate-limit middleware (~40 lines) | Per-IP limits counted in MongoDB, so every serverless instance shares one count; no extra dependency |
| pino | Structured logs with field redaction for tokens and SQL |
| Vitest, Supertest, mongodb-memory-server, Playwright, `@axe-core/playwright`, fast-check | Unit, HTTP, real-DB integration, browser E2E, WCAG 2.1 AA accessibility checks, property-based tests |
| Vercel + MongoDB Atlas | Hosting: static SPA + Express as a serverless function, same origin |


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

See [docs/FRONTEND.md](docs/FRONTEND.md) for the frontend layers and how to swap the UI, and [docs/DESIGN.md](docs/DESIGN.md) for every design decision, failure mode and trade-off.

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

**Data model (MongoDB)**

| Collection | Fields (abridged) | Indexes |
|---|---|---|
| `blueprints` | `slug`, `ownerTokenHash`, `ownerUserId`, `showAuthor`, `title`, `latestRev`, `forkCount`, `forkedFrom {slug, rev}`, `expiresAt`, `createdAt` | unique `slug`; partial `{ownerUserId, createdAt}`; partial `{forkedFrom.slug, createdAt}`; TTL `expiresAt` |
| `revisions` | `blueprintId`, `rev`, `schemaSql`, `seedSql`, `querySql`, `message`, `warnings[{rule, line}]`, `expiresAt` | unique `{blueprintId, rev}`; TTL `expiresAt` |
| `users` | `githubId`, `login`, `name`, `avatarUrl`, `lastLoginAt`, `createdAt` | unique `githubId` |
| `sessions` | `tokenHash`, `userId`, `expiresAt`, `createdAt` | unique `tokenHash`; `userId`; TTL `expiresAt` |
| `proposals` | `parentId`, `number`, `fromSlug`, `fromRev`, `baseRev`, `title`, `body`, SQL snapshot, `status`, `acceptedRev`, `resolvedAt`, `expiresAt` | unique `{parentId, number}`; `{parentId, status, number}`; `{parentId, fromSlug, number}`; TTL `expiresAt` |
| `ratelimits` | `key` (limiter:ip:time-bucket), `count`, `resetAt` | unique `key`; TTL `resetAt` |

- **Expiry** is set at creation and never changes. Revisions and proposals copy it from their blueprint. MongoDB's TTL monitor deletes expired documents, but it can lag by about a minute, so **every read also filters `expiresAt > now`**.
- **Revisions are gap-free under concurrency:** read the max rev, insert rev+1 guarded by the unique index, and retry on duplicate key (with jitter and a bounded retry count). A counter incremented *before* the insert would leave permanent gaps whenever the insert fails afterwards.
- **Delete:** the blueprint goes first, so every child becomes unreachable at once; then its revisions and proposals.

**API**

All routes are under `/api`. The owner token goes in `Authorization: Bearer <token>`, never in the URL.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/blueprints` | – / session | Create (rev 1). Returns `slug` and `ownerToken` **once**. (`90d` requires session.) |
| GET | `/blueprints/:slug?rev=N` | – / session | Latest or a specific revision (`ownedByYou`, `author` when enabled) |
| PATCH | `/blueprints/:slug` | session owner | Toggle `showAuthor` attribution |
| GET | `/blueprints/:slug/revisions` | – | Revision history (metadata only, max 200) |
| POST | `/blueprints/:slug/revisions` | owner (key or session) | New immutable revision |
| POST | `/blueprints/lookup` | – / session | Capability-gated batch summary lookup for 1–50 known slugs (read limiter) |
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
| GET | `/me/proposals` | session | Open proposals across caller's live blueprints (`?status=open\|all`, max 100) |
| GET | `/me/activity` | session | Merged activity feed (revisions, parent fork events without fork slugs, proposals), max 30 |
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

## 5. Setup and installation

**Prerequisites:** Node 22.12 or newer, and Docker (for a local MongoDB). Any MongoDB works instead, such as an Atlas URI.

```bash
git clone https://github.com/yashb404/repodb.git
cd repodb
npm ci
cp .env.example .env
```

`.env` keys:

| Key | Needed | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | The default points at the Docker MongoDB below |
| `PORT` | no | API port, default 3000 |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `APP_ORIGIN` | no | GitHub sign-in. Leave them empty and the app runs without sign-in. |

**Optional GitHub sign-in:** create an OAuth app at GitHub → Settings → Developer settings → OAuth Apps, with:
- **Homepage URL:** `http://localhost:5173`
- **Callback URL:** `http://localhost:5173/api/auth/github/callback`

Put its client id and secret in `.env`, and set `APP_ORIGIN=http://localhost:5173`.

## 6. Run

```bash
docker compose up -d        # MongoDB on 127.0.0.1:27017
npm run dev                 # app on http://localhost:5173, API on :3000 (Vite proxies /api)
```

Open http://localhost:5173, then **Open the playground** and press **Run**.

Tests:

```bash
npm test                    # unit, integration (real mongod), golden (real PGlite) + traceability check
npx playwright install chromium
npm run test:e2e            # browser tests against the production build, a real API and a real mongod
npm run lint && npm run typecheck
```

## 7. Screenshots and demo

| | |
|---|---|
| ![Home](docs/screenshots/dark-landing.png) Home | ![Home, light theme](docs/screenshots/light-landing.png) Home, light theme |
| ![Playground start screen](docs/screenshots/dark-playground-start.png) Playground start screen | ![Blank editor](docs/screenshots/dark-playground-blank.png) Blank editor |
| ![Playground](docs/screenshots/dark-playground.png) Playground: JSONB example | ![Inspector](docs/screenshots/dark-playground-inspector.png) Editor with Inspector |
| ![EXPLAIN ANALYZE](docs/screenshots/dark-explain-analyze.png) Index vs sequential scan | ![How it works](docs/screenshots/dark-how-it-works.png) Eight-step tutorial |
| ![Postgres error](docs/screenshots/dark-postgres-error.png) A Postgres error with its line | ![Save dialog](docs/screenshots/dark-save-dialog.png) Save dialog |
| ![Link and owner key](docs/screenshots/dark-created-dialog.png) Link and owner key, shown once | ![Blueprint](docs/screenshots/dark-blueprint.png) A blueprint at revision 2 |
| ![History](docs/screenshots/dark-history.png) Revision history | ![Compare](docs/screenshots/dark-compare.png) Compare two revisions |
| ![Proposal](docs/screenshots/dark-proposal.png) Reviewing a proposal | ![Settings](docs/screenshots/dark-settings.png) Blueprint settings |
| ![Dashboard](docs/screenshots/dark-dashboard.png) Dashboard, signed in | ![Dashboard, signed out](docs/screenshots/dark-dashboard-signed-out.png) Dashboard, signed out |
| ![Guest session](docs/screenshots/dark-this-browser.png) Guest session & key backup | ![Security page](docs/screenshots/dark-security.png) Security page |
| ![Phone](docs/screenshots/dark-playground-phone.png) Phone layout | ![Phone home](docs/screenshots/dark-landing-phone.png) Phone home |

The screenshots are generated by `scripts/screenshots.ts` against a real API and database: run `npm run build`, then `npx tsx scripts/screenshots.ts`. It writes only the images shown here and checks responsive widths without saving duplicate viewport captures.

**60-second demo script** (reproduce it by hand on the live URL):

| Time | Step |
|---|---|
| 0:00 | Open the home page, then **Open the playground**. On **New database**, choose **Start from an example** → **JSONB filtering**, then press **Run**. |
| 0:08 | In `query.sql`, write `WHERE price > 10` and run: the error names the line and SQLSTATE. Undo. |
| 0:15 | Pick **Index vs sequential scan** and run: the plan changes from a sequential scan to an index scan. |
| 0:22 | **Save & share**, title it, save. Copy the link and the owner key. |
| 0:28 | Open the link in a private window: read-only, runnable. **Fork**, change the query, save revision 2, **Propose changes to parent**. |
| 0:40 | Back in the first window: open **Proposals**, review the diff, **Accept**. The blueprint is now at revision 2; step through **History** and **Compare**. |
| 0:50 | **Sign in with GitHub**, open the **Dashboard**, **Link all to my account**. |
| 0:55 | **Settings** → **Delete blueprint**. Reload the link: not found. |

## 8. AI development experience

I used **Code0** (Frigga's VS Code extension) throughout development, mainly for repository mapping, impact analysis and running approved check plans unattended. Its five logged uses are in [docs/AI_LOG.md](docs/AI_LOG.md), each with what I asked, what it returned and how I checked it.

**Where it helped:**
- The dependency map and function inventory (Entry 3) matched the code apart from one wrong edge and two omissions. Its unused-function list was the most useful part.
- The call-site analysis before adding GitHub sign-in (Entry 5) was accurate, with exact file and line numbers, and saved a manual trace.
- Its permission layer did what it should: unattended runs only ran allow-listed commands and made no code changes (Entry 4).

**Where it fell short:**
- For the first three entries its graph feature returned nothing ("no indexed repositories"), so its maps were rebuilt from `find` and `grep`.
- It ran on a free model with a 50-request daily budget.
- Its unattended report presented checks I had already done as its own work (Entry 4).
- Its test-impact list in Entry 5 was half wrong: two false positives, one understated file and one missed set of direct calls. It also didn't look at the client at all.
- In one run it committed to `main` under my git identity without being asked (Entry 2).

**How I verified everything:** I checked every claim against the code with `grep`, `git show` and reading the cited lines, then reran the commands it reported (`npm run lint`, `typecheck`, `test`, `build`), and deliberately broke code to confirm a test fails. Each claim is marked correct, incorrect, incomplete or overstated in the log. I adopted only what survived.

Claude (Anthropic) was also used for design discussion and code review.

## 9. Tasks where the AI tool was used

| # | Task | What I asked | How it helped | What I verified, and how | Outcome |
|---|---|---|---|---|---|
| 1 | Check the monorepo layering before building features | Map the dependency graph across `scanner`, `server`, `client`, `api`. Does `client` import server code? Does `api/index.js` need build output? | Confirmed the layering, flagged that client isolation was "by discipline, not by typecheck", and spotted stale wording in the design doc | `grep` for server imports in `client/src` (none). Moved `server/dist` away and imported `api/index.js` (`ERR_MODULE_NOT_FOUND`, as claimed). Lint, typecheck, test, build. | **Adopted:** an ESLint `no-restricted-imports` rule so `client/` cannot import server code (DESIGN D25), proven with a throwaway import. **Rejected:** `vercel dev` as a check; Vercel behaviour was verified on a real deploy. |
| 2 | Run the first verification plan and check deploy assumptions | Run its approved plan: checks plus the Vercel items it could test without a deploy | Ran the built API entry without MongoDB: `/api/health` returned 503 with `scannerRules: 5`, proving the shared scanner reaches the server bundle | Reproduced the 503 and the 404 shape myself. `git show --stat` on its commit: one tracking note, no source changes. | Its `vite preview` attempts were rejected as evidence for Vercel's rewrites, which stayed open until a real deploy. New rule: run it on a throwaway branch and read the diff, because it committed to `main` unprompted. |
| 3 | Find dead code and layering mistakes after the first API slice | "Create graph and functions for the current codebase." | A module and function map with callers, produced in about 3 minutes | `grep` for every flagged function; spot-checked line numbers | Layering, client isolation and the unused-function list were correct. One edge was wrong (`RULES` in the service) and two were missing (`schemas → limits`, `mongoose.trusted`). No code changed; the unused functions got callers in the next slices. |
| 4 | Unattended check run | Approved plan tasks, run with no supervision | Reran lint, typecheck, 139 tests, build and `npm audit`, all green | Matched my own run (12 files, 139 tests). `git status`: only its checklist changed. | The counts were correct. Its claims to have verified the deploy items and synced the docs were **overstated** (I had done both earlier), and a "line-pointed review" it cited doesn't exist. Not credited. |
| 5 | Impact analysis before adding session-based ownership | Which files and tests are affected if `loadOwnedBlueprint(slug, token)` accepts a token or a signed-in user? | Exact definition, both call sites and the controller lines; flagged keeping the 401 before any database read | `grep` for the callers and every 401/403 assertion in `server/test` | Call sites adopted as the plan's scope. The test list was corrected: two of its files don't assert owner auth, `forks-and-delete.test.ts` does, and two direct service calls would break at compile time. The client files it missed were added to the plan. |

## Security design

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
| Link enumeration | Unguessable slugs, no listing endpoints, identical 404 for unknown/expired/deleted; `POST /blueprints/lookup` returns only slugs the caller already holds (capped at 50) and returns `openProposals: null` to non-owners |
| Key backup file theft | Backup JSON holds bearer owner tokens, generated client-side only without server upload; UI warns that the file can edit and delete blueprints |
| Token leakage | Never logged (pino redaction), never returned after creation, never stored in plaintext, never in URLs; `Referrer-Policy: no-referrer` because slugs live in URLs |
| Accidental credential upload | Shared scanner: BLOCK → 422 with no override, WARN → saved with warnings; regexes reviewed for catastrophic backtracking |
| Abuse / DoS | Body and field limits, MongoDB-backed rate limits (they work across serverless instances), bounded queries |
| Decompression bomb in local-only links | Streaming decompression aborted at a fixed size; malformed input handled; never auto-run |
| Clickjacking, sniffing, cross-origin calls | helmet defaults, `nosniff`, `frame-ancestors 'none'`, same-origin API (no CORS) |
| Supply chain | Lockfile committed, PGlite pinned to an exact version, `npm audit` in CI, `.env.example` only |

**Production CSP:** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' data: https://avatars.githubusercontent.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://github.com;`. `'unsafe-inline'` styles are an accepted trade-off: CodeMirror injects styles at runtime, and statically served HTML cannot carry per-request nonces. PGlite runs all presets with zero CSP violations without `'unsafe-eval'` or `worker-src blob:`.

## Testing strategy

No mocks of the database or of Postgres: integration tests use a real `mongod` (mongodb-memory-server) and golden tests use real PGlite in Node.

| Layer | What | Tools |
|---|---|---|
| Unit | Scanner true/false positives, false-positive rate on realistic seed data (UUIDs, hashes), regex timing on adversarial input; slug/token generation; Zod schemas; fragment encode/decode round trip (property-based) | Vitest, fast-check |
| Integration | Every endpoint's success path and every error code; index options (unique, TTL) asserted; read-time expiry with a past `expiresAt`; hard delete leaves zero orphans; fork survives parent deletion; non-owner gets 403 | Vitest, Supertest, mongodb-memory-server |
| Concurrency | 20 parallel revision saves → revs 1..20, no gaps, no 500s; forced slug collision → retry succeeds | same |
| Security | NoSQL injection payloads, 413, 429, no list endpoint, no tokens or secrets in responses or logs | same |
| Golden | Preset blueprints executed in Node PGlite with exact expected output; covers every Postgres feature this README claims | Vitest, PGlite |
| E2E smoke & A11y | Run a preset → save → open in a second browser context → fork → delete → 404; CSP blocks outbound fetch; WCAG 2.1 AA across all routes in both themes | Playwright, `@axe-core/playwright` |

See the [traceability matrix](docs/TRACEABILITY.md) (verified automatically by `npm test`) and the [mutation-check table](docs/DESIGN.md#mutation-checks-deliberate-breaks--the-test-that-must-fail).

### Manual real-GitHub smoke checklist
1. **Local (`npm run dev`, dev OAuth app):** sign in, save with 90-day expiry, open `/me`, toggle attribution and regenerate key in Settings, sign out, test Cancel on GitHub.
2. **Production (prod OAuth app):** repeat the same steps.
3. **DevTools check:** verify session cookie has `HttpOnly`, `SameSite=Lax`, `Path=/`, and (`Secure` + `__Host-repodb_session` in production).

## Measured numbers

Measured on 2026-12-12: AMD Ryzen 7 6800H (16 cores), 14.9 GiB RAM, Node 26.15, Chrome 159, Linux. Medians of 10 runs, p90 in brackets.

| What | Result | Reproduce |
|---|---|---|
| Home page: navigation → hero visible (localhost) | 99.0 ms (103.3 ms); 433.6 KB transferred; 0 Postgres requests | `npx tsx scripts/bench/browser-cold-start.ts` (after `npm run build`) |
| Landing → click Open playground → first result (localhost) | 2,245 ms (2,249 ms) direct click vs 1,877 ms (1,879 ms) after 300 ms hover preload | same |
| Playground: navigation → Postgres ready | 1,860 ms (1,904 ms) | same |
| Playground: navigation → first result | 1,944 ms (1,971 ms) | same |
| Same, throttled to 9 Mbit/s with 40 ms latency | 7,114 ms (7,121 ms); 16.7 MB transferred on a cold load | same |
| `PGlite.create()` in Node | 724 ms (766 ms) | `npx tsx scripts/bench/node-pglite.ts` |
| Examples in Node PGlite (JSONB / window ranking / index vs seq) | 4.7 / 3.7 / 175.5 ms | same |
| `docker run postgres:17` → first `select 1` (image already pulled) | 4,730 ms (4,864 ms) | `bash scripts/bench/docker-postgres.sh` |
| Scanner false positives on 1,000 rows of UUIDs, hashes, emails, timestamps and JSON | 0 | `packages/scanner` tests |
| 20 parallel revision saves | revisions 2–21, no gaps, no duplicates, no errors | `server/test/revisions.test.ts` |
| 10 parallel accepts of one proposal | one 200, nine 409s | `server/test/proposals.test.ts` |

The first visit downloads about 16.7 MB (mostly the Postgres WebAssembly binary). Later visits load it from the browser cache.

## Known limitations

- **PGlite is single-connection.** Concurrency, locking and isolation bugs cannot be reproduced.
- Not every Postgres extension is available in PGlite.
- **The scanner is a guardrail, not DLP.** It catches obvious credential patterns and will miss others.
- **Holding the link means read access**, and **losing the owner token without a backup means losing ownership**. Keys can be exported/restored as JSON on `/settings` (`Guest session`); treat any backup file as a secret because it grants write/delete access.
- Owner tokens live in `localStorage`, so an XSS bug could steal them (backup export does not change this). Mitigated by CSP and text-only rendering, but not eliminated.
- Proposals replace the parent's SQL with the fork's version on accept. There is no automatic 3-way merge.
- **Rate limits use fixed windows**, so a client can burst up to twice the limit across a window boundary. Counting a request costs one database write, including reads.
- Fork lists are not shown (only a count), because a fork's slug is its read access.
- **GitHub sign-in does not work on Vercel preview deployments**, because preview URLs change per deploy and the OAuth callback URL is fixed to `APP_ORIGIN`.
- **Sessions are fixed at 14 days**, not sliding.
- **Signing out on one device does not end other sessions**; only deleting the account (`DELETE /api/me`) ends all sessions.
- **An owner key shown once cannot be recovered**, only regenerated from Settings (which immediately invalidates the previous key).
- **Long local-only links (> 8,000 characters)** may be truncated by chat apps or older proxies; the UI warns when a generated link exceeds 8,000 characters and suggests saving to the server instead.
- **Run history is per tab and in memory** (up to 10 runs); refreshing the tab clears it so SQL never lingers in storage.
- **The schema browser lists the `public` schema only** (base tables, columns, keys, and indexes captured after `seed`).

- **The first playground visit downloads about 16.7 MB.** The home and info pages load none of it.

## Related work

Checked on 2026-12-12.

- **[Aiven's PostgreSQL Playground](https://aiven.io/tools/pg-playground)** runs Postgres in the browser via WebAssembly. Its help says it doesn't support shareable session links: you copy the SQL elsewhere instead.
- **[database.build](https://supabase.com/blog/database-build-live-share)** (Supabase) is an in-browser PGlite sandbox with AI assistance. Its "Live Share" gives a connection string that proxies `psql` to the open tab, and it stops working when the tab closes.
- **Crunchy Data's Postgres Playground** runs Postgres in the browser. A 2022 Hacker News thread shows SQL passed in a URL parameter; I didn't confirm that against its current docs.
- I found no in-browser Postgres tool that combines saved, expiring, revocable share links with fork, revision history and proposals.
