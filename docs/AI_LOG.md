# AI Development Log: Code0 (VS Code Extension)

Throughout building **RepoDB**, I used **[Code0](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** (Frigga Cloud's VS Code extension) with **Claude** connected directly inside Code0, working under my active supervision.

My workflow with Code0 followed a strict loop:
1. **Context & Dependency Mapping:** Use Code0's **Graph tool** and workspace analysis to trace module boundaries, file imports, and data-persistence edges before making structural changes.
2. **Supervised Implementation & Refactoring:** Have Code0 (powered by Claude inside the extension) draft or refactor targeted slices across `packages/contract`, `packages/scanner`, `server/`, and `client/src/core/`.
3. **Independent Verification:** Review every diff myself, verify claims with `rg`, TypeScript, and `npm test` / `npm run test:e2e`, and keep only changes that pass every check.

---

## Code0 Graph Captures

Code0's **Graph tool** was especially valuable for verifying monorepo isolation and data flow as the codebase grew:

| Module Dependency Graph | File-Level Dependency Graph | File & Data Persistence Graph |
|---|---|---|
| ![Code0 module dependency graph](image-1.png) | ![Code0 file dependency graph](image-2.png) | ![Code0 file and data persistence graph](image-3.png) |
| *Shows `client`, `server`, `packages`, and `scripts` cleanly separated, with `contract/src` and `scanner/src` as the only shared bridges.* | *First-party file graph centered on `contract/src/index.ts`, connecting Express `routes → controllers → services → models` with React `pages → components → core`.* | *Traces client-side persistence (`writes to it` edges) to ensure browser storage keys stay isolated inside `client/src/core/`.* |

---

## Documented Code0 Development Activities (5 Tasks)

### 1. Monorepo Layering & Workspace Boundary Enforcement

- **Task:** Verify that the npm workspace architecture enforces strict separation between the React frontend, Express/MongoDB backend, and shared pure-TypeScript packages (`@repodb/contract`, `@repodb/scanner`) before scaling features.
- **Files / Packages in Scope:** `packages/contract/`, `packages/scanner/`, `server/`, `client/`, `api/index.js`, `eslint.config.js`
- **How Code0 Helped:** Using Code0's module dependency graph ([image-1.png](image-1.png)) and workspace analysis, Code0 mapped every cross-package edge and flagged that `client/` isolation was initially enforced only by convention rather than tooling, and that `api/index.js` depends on compiled `server/dist` output. Under my supervision, Code0 drafted the ESLint `no-restricted-imports` rule blocking `client/**` from importing `server/**` and aligned `tsconfig` project references.
- **What I Independently Verified, and How:**
  - Inspected the Code0 module graph to confirm zero direct edges between `client` and `server`.
  - Ran `rg -n "server/" client/src` (0 matches) and tested a temporary throwaway import from `server/` inside `client/src/` to confirm ESLint rejected it.
  - Verified `npm run lint`, `npm run typecheck`, and `npm run build` (confirming `tsc -b` builds `contract` and `scanner` before `server`, and `api/index.js` resolves `server/dist`).
- **Outcome:** Adopted the ESLint boundary rule (documented in [DESIGN.md D25](DESIGN.md)) and verified the Vercel build pipeline order early, preventing accidental server-bundle leakage into the client.

---

### 2. Shared Wire Contract & File-Level Dependency Tracing

- **Task:** Eliminate drift between frontend API calls and backend Express routes/validators by extracting a shared `@repodb/contract` package and verifying every caller across the codebase.
- **Files / Packages in Scope:** `packages/contract/src/`, `server/src/routes/`, `server/src/controllers/`, `client/src/core/api.ts`, `client/src/core/route.ts`
- **How Code0 Helped:** Code0's file-level dependency graph ([image-2.png](image-2.png)) visualized `contract/src/index.ts` as the central hub linking the purple `server` cluster (`app.ts`, controllers, services, models) and the blue `client` cluster (`core/api.ts`, `PlaygroundPage.tsx`, `BlueprintPage.tsx`, `Workbench.tsx`). Guided by that graph, Code0 helped extract route builders, field limits, expiry enums, and wire DTOs into `@repodb/contract` so any renamed field fails TypeScript compilation on both sides.
- **What I Independently Verified, and How:**
  - Checked every edge on `server/src/` in the graph to confirm controllers never bypass services to touch Mongoose models directly (`routes → controllers → services → models`).
  - Temporarily renamed a DTO field in `packages/contract` and ran `npm run typecheck` to confirm both `server` and `client` reported compile errors.
  - Ran the full contract and HTTP integration test suite (`npm test`).
- **Outcome:** Zero-dependency `@repodb/contract` became the single source of truth for URLs, limits, and API payloads across the MERN stack.

---

### 3. Client State, LocalStorage Persistence & Headless Core Isolation

- **Task:** Separate all React UI components (`pages/`, `components/`, `ui/`) from business logic, API calls, and `localStorage` persistence (`client/src/core/`) so the UI remains thin and testable.
- **Files / Packages in Scope:** `client/src/core/actions/`, `client/src/core/hooks/`, `client/src/core/storage/`, `client/src/pages/`, `client/src/components/`
- **How Code0 Helped:** Using Code0's file-and-data-flow graph ([image-3.png](image-3.png)), I traced every `writes to it` edge targeting browser storage. Code0 helped refactor stateful workflows (saving, forking, owner-key backup/restore, pinning, and onboarding dismissal) into plain async functions in `client/src/core/actions/` and thin React hooks in `client/src/core/hooks/`, backed by ESLint rules preventing pages from calling `fetch` or storage directly.
- **What I Independently Verified, and How:**
  - Verified in [image-3.png](image-3.png) that all persistence writes originate from `client/src/core/`, not presentational components.
  - Ran `npm run lint` to enforce the `pages/ → core/` boundary.
  - Executed real-API client action tests (`client/test/`) and Playwright E2E persistence tests (`npm run test:e2e`).
- **Outcome:** Clean headless core architecture documented in [FRONTEND.md](FRONTEND.md), allowing UI redesigns without rewriting API, auth, or storage logic.

---

### 4. GitHub OAuth & Session-Based Ownership Impact Analysis

- **Task:** Extend blueprint ownership checks (`loadOwnedBlueprint`) to support both anonymous Bearer owner keys and authenticated GitHub OAuth sessions without breaking capability-URL security.
- **Files / Packages in Scope:** `server/src/services/blueprints.ts`, `server/src/services/revisions.ts`, `server/src/middleware/session.ts`, `server/src/middleware/sameOrigin.ts`, `client/src/core/api.ts`, `client/src/core/auth.ts`
- **How Code0 Helped:** Code0 mapped every call site of `loadOwnedBlueprint`, `addRevision`, and `deleteBlueprint` across `server/src/` and surfaced two critical security invariants: preserving `401 Unauthorized` before database reads when credentials are absent, and pairing `HttpOnly` `SameSite=Lax` session cookies with `Origin` / `Sec-Fetch-Site` CSRF validation (`sameOrigin.ts`). It also identified the client-side `api.ts` header and ownership-detection updates needed so signed-in owners can edit without a localStorage key.
- **What I Independently Verified, and How:**
  - Verified all call sites with `rg -n "loadOwnedBlueprint|addRevision\(|deleteBlueprint\(" server/`.
  - Reviewed `server/test/auth.test.ts` and `server/test/forks-and-delete.test.ts` against a real in-memory `mongod` (`mongodb-memory-server`), testing `401`, `403`, PKCE `state` verification, CSRF rejection, and account deletion unlinking.
  - Verified E2E multi-user flows in `client/e2e/accounts.spec.ts` (save anonymously → sign in → claim → regenerate key → delete).
- **Outcome:** Seamless hybrid ownership (anonymous capability keys + optional zero-scope GitHub OAuth) with full integration and browser test coverage.

---

### 5. Atomic Proposals, Concurrency Hardening & Full-Stack Verification

- **Task:** Implement GitHub-style fork proposals (`POST/GET /proposals`, atomic `accept`/`decline`) and validate concurrency, security, and accessibility across the entire stack.
- **Files / Packages in Scope:** `server/src/services/proposals.ts`, `server/src/services/revisions.ts`, `server/test/proposals.test.ts`, `client/e2e/proposals.spec.ts`, `client/e2e/a11y.spec.ts`
- **How Code0 Helped:** Under my supervision, Code0 implemented the atomic `findOneAndUpdate` state transition (`status: 'open' → 'accepted'`) with rollback if revision allocation fails, plus parallel-accept and permission-matrix tests. It also assisted in running and diagnosing Playwright E2E and `@axe-core/playwright` WCAG 2.1 AA audits across light and dark themes.
- **What I Independently Verified, and How:**
  - Ran `npm test` to verify 10 parallel `accept` requests produce exactly one `200` and nine `409 CONFLICT` responses, and 20 parallel revision saves produce gap-free revisions `2..21`.
  - Performed mutation checks (temporarily breaking guards/checks in `server/` and `packages/scanner` to confirm tests catch them, then reverting).
  - Ran the full 5-command gate: `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.
- **Outcome:** Production-verified concurrency safety, strict CSP compliance, and zero WCAG 2.1 AA violations across all routes and themes.
