# RepoDB

[![CI](https://github.com/yashb404/repodb/actions/workflows/ci.yml/badge.svg)](https://github.com/yashb404/repodb/actions/workflows/ci.yml)

**Real PostgreSQL in your browser tab, versioned and shared like a GitHub repository.** Write a schema, seed it, and query it locally in WebAssembly, then share a link that anyone can run, fork, and propose changes back to.

**Live Demo:** https://repodb-tau.vercel.app

![RepoDB playground](docs/screenshots/dark-playground.png)

**Quick Navigation:** [Features](#2-features-and-functionality) · [Technologies](#3-technologies-used) · [Architecture](#4-application-architecture) · [Setup](#5-setup-and-installation) · [Run & Test](#6-running-the-application) · [Screenshots & Demo](#7-screenshots-and-demonstration) · [AI Experience (Code0)](#8-ai-development-experience-code0) · [Code0 Tasks](#9-specific-code0-development-tasks) · [Security](#security-design) · [Testing](#testing-and-debugging) · [Benchmarks](#measured-performance) · [Known Limitations](#known-limitations)

---

## 1. Project Name and Description

**RepoDB** solves a recurring engineering problem: a SQL bug report or schema question is hard to reproduce without the exact `CREATE TABLE` schema, seed data, and query that triggered it, and traditional SQL fiddles execute untrusted SQL on someone else's server.

RepoDB runs a real **PostgreSQL** engine ([PGlite](https://pglite.dev), Postgres compiled to WebAssembly) **directly inside the browser tab**. The **MERN** backend (MongoDB, Express.js, React.js, Node.js) stores only SQL text, immutable revisions, expiry timestamps, and capability/OAuth ownership; **the server never executes SQL**.

| GitHub Concept | RepoDB Equivalent |
|---|---|
| Repository | **Blueprint**: `schema.sql`, `seed.sql`, and `query.sql` |
| Commit | **Revision**: immutable snapshot with a commit message; `?rev=N` links never drift |
| Fork | **Fork**: copy any revision into your own independent blueprint and iterate |
| Pull Request | **Proposal**: submit changes from a fork back to the parent owner for diff review & atomic merge |
| Repo Admin | **Owner Key** (shown once on creation) or **GitHub Account** (optional OAuth sign-in) |

**Privacy & Execution Model:**
- **Execution is always local:** SQL runs inside an isolated Web Worker in the visitor's browser.
- **Saving uploads SQL text only:** Shared links (`/b/:slug`) store SQL snapshots in MongoDB with strict size limits and automatic TTL expiry (1 hour to 30 days, or 90 days when signed in).
- **Local-only links:** `/local#v1.<payload>` compresses SQL into the URL `#fragment`, which browsers never transmit to the server.
- **Asynchronous collaboration:** Built for sharing, forking, reviewing diffs, and accepting proposals cleanly without live co-editing complexity.

---

## 2. Features and Functionality

### SQL Workspace & Execution
- **Isolated In-Browser Postgres:** Executes `schema.sql`, `seed.sql`, and `query.sql` sequentially in a fresh PGlite Web Worker per run, reporting every result set, per-file execution timing, and exact PostgreSQL errors with line numbers and `SQLSTATE` codes.
- **Live Schema Browser:** Inspects `public` schema tables, columns, primary keys, nullability, and indexes immediately after `seed.sql` completes.
- **Runaway Query Cancellation:** Clicking **Stop** terminates the underlying Web Worker immediately and provisions a clean worker for the next run.
- **Productivity Tools:** SQL formatting (`Format` / `Shift+Alt+F`), RFC 4180 CSV and GitHub Markdown result export, in-memory **Run history** (last 10 runs with one-click restore), multi-section `.sql` import/export, keyboard shortcuts (`?`, `Alt+1/2/3`, `Ctrl/⌘+Enter`), and an **Open in RepoDB** README badge generator.
- **Built-in Examples:** Curated presets covering JSONB filtering, window-function ranking, and `EXPLAIN ANALYZE` index vs. sequential scan comparisons.
- **Secret Scanner Guardrail:** Pure-TypeScript scanner (`@repodb/scanner`) warns pre-upload in the browser and enforces `422 SECRET_DETECTED` on the server for AWS keys, private keys, and credentialed connection strings.

### Versioning, Sharing & Collaboration
- **Capability Links & Revisions:** Saves blueprints to unguessable 21-character slugs (`/b/:slug`) with a one-time 32-byte owner key; owners can append up to 200 immutable revisions and browse commit history.
- **Side-by-Side / Unified Revision Diffs:** Compare any two revisions at `/b/:slug/compare?base=&head=` across `schema.sql`, `seed.sql`, and `query.sql`.
- **Forks & Proposals:** Visitors can fork any revision (including unsaved edits). Direct forks can open private proposals back to the parent owner, who sees the diff against the current head, a warning if the parent has moved on, and can atomically **Accept** (appending a new revision) or **Decline**.
- **Hard Delete:** Owners can permanently delete a blueprint along with all of its revisions and proposals.
- **Zero-Upload Local Links:** Generate `/local#v1.<payload>` URLs with bounded streaming decompression and no auto-execution.

### Accounts, Dashboard & Interface
- **Unified Dashboard (`/me`):** Works both signed in and as a **Guest session**, merging account blueprints and browser-held owner keys with live stats, expiry progress bars, category filters (`All`, `Forks`, `Has proposals`, `Expiring`), pins, and a signed-in **Recent activity** feed.
- **Optional GitHub OAuth:** Zero-scope GitHub sign-in using PKCE (`S256`), `state`, `HttpOnly` cookies, and same-origin CSRF protection. Signed-in users can claim anonymous saves, regenerate owner keys, toggle author attribution, and delete their account cleanly.
- **Guest Session & Key Backup (`/settings`):** Export and restore saved owner keys as a local JSON backup file without server involvement.
- **Interactive Tutorial (`/how-it-works`) & Accessibility:** Eight-step guided tour with a one-time welcome prompt, light and dark themes, responsive desktop/tablet/mobile layouts, and verified **WCAG 2.1 AA** compliance.

---

## 3. Technologies Used

| Layer | Technology | Role in RepoDB |
|---|---|---|
| **MERN Core** | **MongoDB + Mongoose** | Document storage for blueprints, revisions, proposals, users, sessions, and distributed rate limits with native TTL expiry indexes |
| **MERN Core** | **Express.js 5** | REST API (`routes → controllers → services → models`), security headers (`helmet`), validation, CSRF, and centralized error handling |
| **MERN Core** | **React.js + Vite** | Strict-typed SPA (`client/src/pages/` & `components/` render-only over a headless `client/src/core/` layer) |
| **MERN Core** | **Node.js (v22+)** | API runtime, TypeScript build orchestration, and Vercel serverless entry |
| **In-Browser DB** | **PGlite (PostgreSQL WASM)** | Real PostgreSQL inside a Web Worker in production and in Node.js for golden tests |
| **Language & Validation** | **TypeScript (strict) + Zod** | End-to-end type safety across `@repodb/contract`, `@repodb/scanner`, `server`, and `client`; Zod blocks NoSQL operator injection |
| **Editor & Styling** | **CodeMirror 6, `sql-formatter`, Tailwind CSS v4** | Lightweight SQL editor with cursor/line tracking, lazy-loaded Postgres formatter, and accessible design tokens |
| **Diffing & Security** | **`diff`, `nanoid`, `helmet`, `pino`** | Revision/proposal diffs, cryptographic slugs/tokens, strict CSP headers, and redacted structured logging |
| **Testing & Quality** | **Vitest, Supertest, `mongodb-memory-server`, Playwright, `@axe-core/playwright`, `fast-check`** | Unit, real-DB integration, property-based, concurrency, golden SQL, E2E browser, and WCAG 2.1 AA tests |

---

## 4. Application Architecture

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
  DB[(MongoDB<br/>blueprints · revisions · proposals<br/>users · sessions · ratelimits)]
  Browser -- HTML/JS/WASM --> STATIC
  CORE -- "JSON: SQL text only" --> API
  API --> DB
```

For detailed architecture and implementation guides, see:
- **[docs/FRONTEND.md](docs/FRONTEND.md)**: Headless `client/src/core/` contract, routes, hooks, and UI replacement guide.
- **[docs/DESIGN.md](docs/DESIGN.md)**: Full architectural decision log (D1–D89+), failure modes, and mutation checks.
- **[docs/TRACEABILITY.md](docs/TRACEABILITY.md)**: Automated requirement-to-test traceability matrix verified on every `npm test`.
- **[docs/AI_LOG.md](docs/AI_LOG.md)**: Detailed Code0 development log and dependency graph captures.

### Monorepo Layout (npm workspaces)

| Path | Responsibility |
|---|---|
| `packages/contract` | Shared wire types, field limits, expiry enums, and route builders (`@repodb/contract`). Zero dependencies. |
| `packages/scanner` | Pure-TS secret scanner (`@repodb/scanner`). Used client-side for warnings and server-side for `422` enforcement. |
| `server/` | Express 5 API (`routes → controllers → services → models`) and middleware (helmet, rate limit, Zod validation, CSRF, session, error handler). |
| `client/` | React + Vite + Tailwind v4 SPA (`core/` headless logic, `ui/` primitives, `components/` & `pages/` render-only). |
| `api/` | Thin Vercel serverless entry re-exporting compiled `server/dist`. |

### Key Flows

<details>
<summary>Save, Concurrent Revisions, and Fork / Proposal Sequences</summary>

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
  Note over A1,A2: Two owner tabs save concurrently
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

</details>

### Data Model & API Summary

| Collection | Key Fields (abridged) | Indexes |
|---|---|---|
| `blueprints` | `slug`, `ownerTokenHash`, `ownerUserId`, `showAuthor`, `title`, `latestRev`, `forkCount`, `forkedFrom`, `expiresAt` | unique `slug`; partial `{ownerUserId, createdAt}`; partial `{forkedFrom.slug, createdAt}`; TTL `expiresAt` |
| `revisions` | `blueprintId`, `rev`, `schemaSql`, `seedSql`, `querySql`, `message`, `warnings`, `expiresAt` | unique `{blueprintId, rev}`; TTL `expiresAt` |
| `proposals` | `parentId`, `number`, `fromSlug`, `fromRev`, `baseRev`, `title`, `body`, SQL snapshot, `status`, `acceptedRev`, `expiresAt` | unique `{parentId, number}`; `{parentId, status, number}`; TTL `expiresAt` |
| `users` / `sessions` | `githubId`, `login`, `tokenHash`, `userId`, `expiresAt` | unique `githubId`; unique `tokenHash`; TTL `expiresAt` |
| `ratelimits` | `key` (`limiter:ip:bucket`), `count`, `resetAt` | unique `key`; TTL `resetAt` |

- **Capability + Auth API (`/api`):** Covers `/blueprints` CRUD, revisions, batch `/blueprints/lookup` (capability-gated, max 50 slugs), `/forks`, `/claim`, `/key` rotation, `/proposals` (`create`, `list`, `detail`, atomic `accept` / `decline`), `/auth/github/*`, and `/me/*` (`blueprints`, `proposals`, `activity`, `DELETE /me`). There is deliberately **no public list, search, or recent endpoint**.
- **Standardized Errors:** `{ "error": { "code", "message", "details?", "requestId" } }` (`VALIDATION_ERROR` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404 for unknown/expired/deleted, `CONFLICT` 409, `PAYLOAD_TOO_LARGE` 413, `SECRET_DETECTED` 422, `RATE_LIMITED` 429, `INTERNAL` 500).
- **Limits:** Body 128 KB; schema 32 KB, seed 64 KB, query 16 KB; message 200 chars; title 100 chars; 200 revisions per blueprint; writes 30 / 10 min per IP; reads 300 / 10 min per IP.

---

## 5. Setup and Installation

**Prerequisites:** Node.js `>= 22.12` and Docker (for local MongoDB, or an Atlas `MONGODB_URI`).

```bash
git clone https://github.com/yashb404/repodb.git
cd repodb
npm ci
cp .env.example .env
```

**Environment variables (`.env`):**

| Key | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | Yes | MongoDB connection string (default points to local Docker MongoDB) |
| `PORT` | No | Express API port (default `3000`) |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `APP_ORIGIN` | No | Enables GitHub OAuth sign-in; leave empty to run without sign-in |

*(Optional GitHub OAuth local setup: create a GitHub OAuth App with Homepage URL `http://localhost:5173`, Callback URL `http://localhost:5173/api/auth/github/callback`, and set `APP_ORIGIN=http://localhost:5173`.)*

---

## 6. Running the Application

```bash
docker compose up -d        # Start local MongoDB on 127.0.0.1:27017
npm run dev                 # Start Vite client (:5173) and Express API (:3000)
```

Open **http://localhost:5173**, click **Open the playground**, choose an example or **Blank database**, and press **Run**.

**Verification & Build Commands:**

```bash
npm run lint && npm run typecheck   # ESLint boundary checks + strict TypeScript across all workspaces
npm test                            # Unit, real-mongod integration, golden PGlite, and traceability checks
npm run build                       # Production build (contract, scanner, server, client)
npx playwright install chromium
npm run test:e2e                    # Full browser E2E + CSP + axe-core WCAG 2.1 AA suite
```

---

## 7. Screenshots and Demonstration

| | |
|---|---|
| ![Home](docs/screenshots/dark-landing.png) Home | ![Home, light theme](docs/screenshots/light-landing.png) Home (light theme) |
| ![Playground start screen](docs/screenshots/dark-playground-start.png) Playground start screen | ![Blank editor](docs/screenshots/dark-playground-blank.png) Blank editor |
| ![Playground](docs/screenshots/dark-playground.png) Playground: JSONB example | ![Inspector](docs/screenshots/dark-playground-inspector.png) Editor with Inspector |
| ![EXPLAIN ANALYZE](docs/screenshots/dark-explain-analyze.png) Index vs. sequential scan | ![How it works](docs/screenshots/dark-how-it-works.png) Eight-step tutorial |
| ![Postgres error](docs/screenshots/dark-postgres-error.png) Postgres error with line & SQLSTATE | ![Save dialog](docs/screenshots/dark-save-dialog.png) Save dialog |
| ![Link and owner key](docs/screenshots/dark-created-dialog.png) Link and one-time owner key | ![Blueprint](docs/screenshots/dark-blueprint.png) Saved blueprint (rev 2) |
| ![History](docs/screenshots/dark-history.png) Revision history | ![Compare](docs/screenshots/dark-compare.png) Revision diff compare |
| ![Proposal](docs/screenshots/dark-proposal.png) Proposal diff review | ![Settings](docs/screenshots/dark-settings.png) Blueprint settings |
| ![Dashboard](docs/screenshots/dark-dashboard.png) Dashboard (signed in) | ![Dashboard, signed out](docs/screenshots/dark-dashboard-signed-out.png) Dashboard (Guest session) |
| ![Guest session](docs/screenshots/dark-this-browser.png) Guest session & key backup | ![Security page](docs/screenshots/dark-security.png) Security architecture page |
| ![Phone](docs/screenshots/dark-playground-phone.png) Mobile playground | ![Phone home](docs/screenshots/dark-landing-phone.png) Mobile home |

Screenshots are generated deterministically against a real API and database via `npx tsx scripts/screenshots.ts` after `npm run build`.

**60-Second Walkthrough:**
1. **0:00**: Open the home page → **Open the playground** → **Start from an example → JSONB filtering** → **Run**.
2. **0:08**: Introduce a SQL mistake in `query.sql` and run: observe the line number and `SQLSTATE`, then undo.
3. **0:15**: Switch to **Index vs sequential scan** via **Examples** and run to compare query plans.
4. **0:22**: Click **Save & share**, set a title, save, and copy the share link + one-time owner key.
5. **0:28**: Open the link in a second browser context, **Fork**, edit `query.sql`, save revision 2, and **Propose changes to parent**.
6. **0:40**: In the parent tab, open **Proposals**, review the diff, **Accept**, and inspect **History** and **Compare**.
7. **0:50**: **Sign in with GitHub**, open **Dashboard (`/me`)**, and claim local blueprints with **Link all to my account**.
8. **0:55**: Open **Settings** → **Delete blueprint** and reload the link to confirm `404`.

---

## 8. AI Development Experience (Code0)

I used **[Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** (Frigga Cloud's VS Code extension) throughout development, with **Claude** connected directly inside Code0 working under my active supervision.

- **Code0 Graph-Driven Architecture:** Code0's built-in **Graph tool** was instrumental for tracing module boundaries, first-party file dependencies, and client-side data persistence across the monorepo. Inspecting those graphs caught boundary risks early and kept `client/`, `server/`, and `packages/` cleanly decoupled.
- **Supervised Implementation & Refactoring:** Inside Code0, I directed Claude on well-scoped tasks: extracting `@repodb/contract`, separating `client/src/core/` from presentational React components, analyzing impact before adding GitHub OAuth session ownership, and hardening atomic proposal acceptance.
- **Independent Verification Discipline:** Every change produced inside Code0 was reviewed line-by-line against `git diff`, cross-checked with `rg` and TypeScript, and validated against real `mongod`, real PGlite, and Playwright E2E suites, including deliberate mutation checks to prove tests fail when invariants are broken.

<details>
<summary>Code0 Graph Tool Captures (Module, File, and Data Persistence Graphs)</summary>

| Module Graph (`docs/image-1.png`) | File Graph (`docs/image-2.png`) | Data Persistence Graph (`docs/image-3.png`) |
|---|---|---|
| ![Code0 module graph](docs/image-1.png) | ![Code0 file graph](docs/image-2.png) | ![Code0 data graph](docs/image-3.png) |

</details>

See **[docs/AI_LOG.md](docs/AI_LOG.md)** for the complete, verified log of Code0 activities and graph analyses.

---

## 9. Specific Code0 Development Tasks

| # | Activity | How Code0 Helped | What I Independently Verified | Final Outcome |
|---|---|---|---|---|
| 1 | **Monorepo Layering & Boundary Enforcement** | Mapped workspace dependencies with Code0's module graph ([image-1.png](docs/image-1.png)), flagging that `client/` isolation relied on convention and drafting the ESLint `no-restricted-imports` rule. | Tested a throwaway `server/` import inside `client/src/` to confirm ESLint failed; verified `npm run lint && npm run typecheck && npm run build`. | Enforced zero direct `client → server` imports ([DESIGN.md D25](docs/DESIGN.md)) and verified Vercel build order (`contract` → `scanner` → `server` → `api`). |
| 2 | **Shared Contract & File Dependency Tracing** | Visualized `contract/src/index.ts` as the central bridge between Express and React in Code0's file graph ([image-2.png](docs/image-2.png)), helping extract shared DTOs, limits, and route builders into `@repodb/contract`. | Verified `routes → controllers → services → models` layering in the graph, temporarily renamed a contract field to confirm dual-side compile errors, and ran `npm test`. | Eliminated client/server API and route drift with a zero-dependency shared contract package. |
| 3 | **Headless Client Core & Storage Isolation** | Traced `writes to it` persistence edges in Code0's data graph ([image-3.png](docs/image-3.png)) to separate API calls, actions, hooks, and `localStorage` from React UI components. | Confirmed in the graph and via `npm run lint` that all storage writes originate in `client/src/core/`, and ran client action + Playwright E2E tests. | Clean separation documented in [docs/FRONTEND.md](docs/FRONTEND.md), enabling UI redesigns without rewriting business logic. |
| 4 | **GitHub OAuth & Session Ownership Impact Analysis** | Mapped all callers of `loadOwnedBlueprint`, `addRevision`, and `deleteBlueprint` before adding GitHub OAuth, identifying `401`-before-DB invariants, CSRF checks, and client auth header updates. | Verified every call site with `rg`, ran `auth.test.ts` and `forks-and-delete.test.ts` against real `mongod`, and ran `accounts.spec.ts` in Playwright. | Hybrid anonymous Bearer-key + zero-scope GitHub OAuth ownership shipped with full integration and E2E coverage. |
| 5 | **Atomic Proposals & Full-Stack Verification** | Implemented atomic `findOneAndUpdate` proposal acceptance with revision-failure rollback, parallel-accept tests, and Playwright + `@axe-core/playwright` WCAG 2.1 AA audits. | Verified 10 parallel accepts yield one `200` and nine `409`s, ran mutation checks, and passed the full 5-command gate (`lint`, `typecheck`, `test`, `build`, `test:e2e`). | Race-free proposal resolution, strict CSP compliance, and zero accessibility violations across themes. |

---

## Security Design

**Capability URLs + Optional Zero-Scope GitHub OAuth:**
- **Cookies & CSRF:** `HttpOnly`, `SameSite=Lax`, `Path=/` (`__Host-` + `Secure` over HTTPS), paired with `middleware/sameOrigin.ts` checking `Origin === APP_ORIGIN` or `Sec-Fetch-Site: same-origin` on unsafe requests.
- **NoSQL & XSS Defense:** Strict Zod schemas reject non-primitive inputs before Mongoose (`sanitizeFilter` enabled); UI renders escaped text only with zero `dangerouslySetInnerHTML`.
- **Production CSP:** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; img-src 'self' data: https://avatars.githubusercontent.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://github.com;`.

---

## Testing and Debugging

No mocks of MongoDB or PostgreSQL: server integration tests run against real `mongod` (`mongodb-memory-server`), golden SQL tests run against real PGlite in Node, and E2E tests run against the production Vite build and Express API in Chromium.

| Layer | Coverage | Tools |
|---|---|---|
| **Unit & Property** | Secret scanner true/false positives & ReDoS timing, slug/token entropy, Zod boundaries, `#fragment` round-trip | Vitest, `fast-check` |
| **Integration & Concurrency** | Every endpoint & error code, TTL/unique index assertions, 20 parallel revision saves, 10 parallel proposal accepts | Vitest, Supertest, `mongodb-memory-server` |
| **Golden SQL** | Every built-in preset executed in real PGlite with exact expected output & errors | Vitest, PGlite |
| **E2E, CSP & A11y** | Run, save, fork, propose, compare, OAuth, guest backup, CSP fetch/script blocks, WCAG 2.1 AA in light & dark themes | Playwright, `@axe-core/playwright` |

See **[docs/TRACEABILITY.md](docs/TRACEABILITY.md)** (checked automatically by `npm test`) and the **[mutation checks](docs/DESIGN.md#mutation-checks-deliberate-breaks--the-test-that-must-fail)**.

---

## Measured Performance

Measured on 2026-12-12 (AMD Ryzen 7 6800H, 14.9 GiB RAM, Node 26.15, Chrome 159, Linux; medians of 10 runs, p90 in brackets):

| Metric | Result | Reproduce |
|---|---|---|
| Home page navigation → hero visible | 99.0 ms (103.3 ms); 433.6 KB; 0 Postgres requests | `npx tsx scripts/bench/browser-cold-start.ts` |
| Playground navigation → Postgres ready | 1,860 ms (1,904 ms) | same |
| Playground navigation → first result | 1,944 ms (1,971 ms) | same |
| Cold load throttled (9 Mbit/s, 40 ms RTT) | 7,114 ms (7,121 ms); 16.7 MB transferred | same |
| `docker run postgres:17` → first `select 1` | 4,730 ms (4,864 ms) | `bash scripts/bench/docker-postgres.sh` |
| 20 parallel revision saves | Revisions 2–21, zero gaps or 500s | `server/test/revisions.test.ts` |
| 10 parallel proposal accepts | One `200`, nine `409 CONFLICT`s | `server/test/proposals.test.ts` |

---

## Known Limitations

- **Single-connection PGlite:** Multi-session locking and isolation races cannot be reproduced inside a single browser tab; not all PostgreSQL extensions are bundled in WASM.
- **First playground cold load:** Downloads ~16.7 MB (mostly the PGlite WASM binary, cached afterwards); public pages (`/`, `/how-it-works`, `/security`) load zero WASM.
- **Scanner scope:** The secret scanner is a guardrail against obvious credential patterns, not full enterprise DLP.
- **Capability model trade-offs:** Holding a link grants read access; losing an unbacked owner key forfeits write access (recoverable only via Settings key backup or GitHub account claim).
- **No 3-way SQL merge:** Accepting a proposal replaces the parent's SQL with the proposal's snapshot (with a warning if the parent has moved on since `baseRev`).
- **Fixed-window rate limits & 14-day sessions:** Rate limits use MongoDB fixed windows; OAuth sessions last 14 days and `DELETE /api/me` revokes all active sessions.
- **Local-only link length:** Links over 8,000 characters warn that older proxies or chat clients may truncate long URLs.
