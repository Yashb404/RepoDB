# Frontend Architecture & Contract

This guide explains how to build, restyle, or replace the RepoDB UI by importing [`client/src/core/`](../client/src/core/) and [`@repodb/contract`](../packages/contract/) without touching the server or business logic.

## 1. Routes the frontend must serve

All route builders live in `@repodb/contract` (`packages/contract/src/routes.ts`) and are re-exported from `client/src/core/route.ts`:

| Path | Builder | Purpose |
|---|---|---|
| `/` | `landingPath` | Public landing page. Must **not** load PGlite or the Web Worker. |
| `/how-it-works` | `howItWorksPath` | Public eight-step tutorial, FAQ, and architecture overview. Must **not** load PGlite or the Web Worker. |
| `/security` | `securityPath` | Public page: what the server stores, owner keys, scanner, expiry, CSP. Must **not** load PGlite or the Web Worker. |
| `/new` (`?preset=<id>`) | `playgroundPath(preset?)` | Bare `/new` shows the start screen; preset URLs and the Blank database choice open the SQL workspace. |
| `/local` (`#v1.<payload>`) | `localPath` | Decodes a local-only link from the URL `#fragment`; never uploads or auto-runs SQL. |
| `/b/:slug` (`?rev=N`) | `blueprintPath(slug, rev, 'sql')` | Blueprint SQL tab (view/run, owner save revision, fork). |
| `/b/:slug/history` | `blueprintPath(slug, undefined, 'history')` | Revision commit list. |
| `/b/:slug/compare?base=&head=` | `blueprintPath(slug, undefined, 'compare', { base, head })` | Line diff between any two revisions. |
| `/b/:slug/proposals` | `blueprintPath(slug, undefined, 'proposals')` | Owner-only list of incoming proposals. |
| `/b/:slug/proposals/:n` | `blueprintPath(slug, undefined, 'proposals', { proposalNumber })` | Proposal detail, diff against parent head, accept/decline. |
| `/b/:slug/settings` | `blueprintPath(slug, undefined, 'settings')` | Owner-only settings (sharing, key regen, claim, attribution, delete). |
| `/me` | `dashboardPath` | User dashboard merging account blueprints and browser-key lookups (`useDashboard`), plus signed-in **Recent activity**. |
| `/me/proposals` | `myProposalsPath` | Signed-in inbox of open proposals grouped across all blueprints owned by the caller. |
| `/settings` | `accountPath` | Account profile when signed in plus Guest session owner-key management, JSON backup/restore, preferences, and browser reset (accessible when signed out without redirecting). |

- After GitHub OAuth sign-in, the server redirects to any path matching `RETURN_TO_PATTERN` (from `@repodb/contract`), including valid `/new?preset=...` playground links.
- On OAuth failure, the server redirects to `/?auth_error=<denied|state|github>` (`AUTH_ERROR_CODES`). Strip `auth_error` with `history.replaceState` after displaying the banner.

## 2. How auth works from the browser

- **Sign-in:** Full-page navigation (`<a href={signInHref(returnTo)}>`) to `/api/auth/github/start?returnTo=...`. Never `fetch()`.
- **Session:** `HttpOnly`, `SameSite=Lax`, `Path=/` cookie (`__Host-repodb_session` on HTTPS, `repodb_session` on HTTP), sent automatically on same-origin requests.
- **Owner keys:** Sent in `Authorization: Bearer <token>` when editing/deleting anonymously or claiming a blueprint.
- **CSRF:** Unsafe methods (`POST`, `PATCH`, `DELETE`) carrying the session cookie must be same-origin (`Origin` or `Sec-Fetch-Site: same-origin`).
- **Feature flag:** `GET /api/auth/me` returns `{ enabled, user }`. When `enabled === false`, hide all sign-in UI.

## 3. The headless core API (`client/src/core/`)

### Hooks (`client/src/core/hooks/`)
- `useWelcome()` — Shows the one-time app-page tutorial prompt until dismissed or opened; persists `repodb:welcome-seen:v1` in localStorage.
- `useAuth()` — Returns `{ loading, enabled, user }`; loads `/api/auth/me` once at startup.
- `useLinkNotice()` — Returns `{ show, pendingCount, dismiss }` for unlinked localStorage blueprints when signed in.
- `useBlueprint(slug, rev)` — Loads a blueprint, tracks dirty SQL state, ownership (`localKey || ownedByYou`), busy state, `ApiError`, and exposes `actions`: `saveRevision`, `fork`, `remove`, `linkToAccount`, `regenerateKey`, `forgetLocalKey`, `setAttribution`.
- `useRevisions(slug, enabled)` — Fetches `GET /api/blueprints/:slug/revisions` metadata (`{ revList }`).
- `useCompare(slug, base, head)` — Fetches both revisions in parallel and returns `{ state: 'loading'|'single'|'missing'|'failed'|'ready', base, head, diff: InputDiff, revisions }`. `InputDiff` contains `{ added, removed, fields: FieldDiff[] }`, where each `FieldDiff` has `{ field, added, removed, hunks }` and each hunk line has `{ kind: 'add'|'del'|'ctx', text, oldNo, newNo }`.
- `useProposals(slug, isOwner, ownedByYou)` — Loads incoming proposals for a blueprint owner (`{ proposals, openCount, error, reload }`).
- `useProposal(slug, proposalNumber, isOwner, ownedByYou, parentHead)` — Loads proposal detail, computes `diffInputs(parentHead, detail)`, and exposes `accept()` / `decline()`.
- `useOutgoingProposals(forkSlug, parentSlug, isForkOwner, forkOwnedByYou)` — Loads proposals sent from a fork to its parent and exposes `propose()`.
- `useMyBlueprints()` — Returns `{ enabled, authLoading, user, serverList, localEntries, unlinked, openProposalTotal, error, claimStatus, claiming, deleting, linkAll, remove, reload }`. Each `MyBlueprint` includes `openProposals`, `updatedAt`, and `lastMessage`.
- `useDashboard()` — Merges `useMyBlueprints()` with batched `POST /api/blueprints/lookup` results for `listOwned()` keys into `DashboardItem[]`, exposes stale/expired local entries (`staleEntries`, `forgetStale`), `stats`, `needsReview`, `expiringSoon`, and signed-in `activity`.
- `useMyProposals()` & `useOpenProposalCount(route)` — Fetch `GET /api/me/proposals?status=open`, group proposals by parent blueprint, and power the sidebar badge count.
- `useLocalProfile()` — Inspects `listOwned()` live/unavailable status via `api.lookup`, computes `firstSavedAt`, and exposes `forget`, `downloadBackup`, `restoreBackup` (Zod-validated), and `clearAll`.
- `useRecent(limit)` — Subscribes to `repodb:recent:v1` (`core/recent.ts`) updated by `useBlueprint` on load/404.
- `usePins()` — Persists per-browser pinned slugs under `repodb:pins:v1` (`{ pinned, toggle }`).
- `useOnboarding({ serverList, localEntries })` — Computes the first-visit checklist (`Run an example`, `Save a blueprint`, `Fork something`, `Sign in with GitHub`) from `repodb:has-run:v1` and owned/forked/auth state (`{ visible, steps, doneCount, totalCount, dismiss }`).
- `usePlaygroundSave()` — Returns `{ saving, error, clearError, save }` for creating a new blueprint from `/new`.
- `useAccount()` — Returns `{ enabled, loading, user, count, busy, error, signOut, deleteAccount, refreshAuth }`.
- `useEngine()` (`core/runner/useEngine.ts`) — Manages the PGlite Web Worker lifecycle, spare worker warm-up, `run` (including pre-query `Catalog`), `history` (`useRunHistory`), and `stop`.
- `useRunHistory()` (`core/hooks/useRunHistory.ts`) — Keeps up to 10 recent runs in memory (`MAX_RUN_HISTORY`) with status, row count, and timing.

### Playground and sidebar data

- The playground start screen is rendered when `/new` has no preset or staged SQL import. `useDashboard()` supplies up to three recent blueprint cards; examples are sourced from `core/presets.ts`.
- The sidebar's "Your blueprints" list uses `useDashboard()` (account blueprints merged with browser-key lookups), `usePins()` for pinned-first ordering, and `useRecent()` for other users' blueprints under "Recently viewed". The search field filters title and slug locally.
- The editor workspace is mounted behind `WorkspaceShell`; pages render state and callbacks, while `useEngine()` and the core hooks own execution and persistence.
- On desktop, the Files and Inspector columns and the Results height use keyboard-accessible splitters; their dimensions persist with `usePersistentNumber()`. Phones use the Files, Editor, Results, and Inspector tabs instead.

### Plain async actions (`client/src/core/actions/`)
Every action takes `ctx: { api: ApiClient, storage?: StorageLike }` plus arguments, has no React dependency, and returns data or throws `ApiError`:
- `saveNewBlueprint(ctx, input, title, expiry): Promise<Created>` — Pre-scans for BLOCK secrets, creates blueprint, saves owner key in `storage`.
- `saveRevision(ctx, slug, input, message, ownedByYou): Promise<AddRevisionResult>` — Pre-scans and saves a new immutable revision using local key or session.
- `forkBlueprint(ctx, slug, rev, expiry, title, editedInput?): Promise<Created>` — Forks a revision; if `editedInput` is given, pre-scans it and appends revision 2 (`"Edits made before forking"`).
- `deleteBlueprint(ctx, slug, ownedByYou): Promise<void>` — Deletes the blueprint on the server and forgets the local key.
- `linkToAccount(ctx, slug): Promise<{ slug: string }>` — Claims an anonymous blueprint using its stored owner key.
- `linkAll(ctx, entries): Promise<{ linked: number; skipped: number }>` — Sequentially claims local entries and forgets any that return `404`.
- `regenerateKey(ctx, slug, title, ownedByYou): Promise<string>` — Rotates the owner key and updates `storage`.
- `setAttribution(ctx, slug, showAuthor): Promise<{ slug: string; showAuthor: boolean }>` — Toggles public `@login` display.
- `signOut(ctx): Promise<void>` — Calls `POST /api/auth/logout`.
- `deleteAccount(ctx): Promise<void>` — Calls `DELETE /api/me`.
- `client/src/core/dashboard.ts` exports pure helpers (`mergeDashboardItems`, `computeDashboardStats`, `filterDashboardItems`, `sortBlueprints`, `expiryProgress`, `parseBlueprintLinkInput`, `partitionPinned`, `parsePins`, `computeOnboardingSteps`).
- `client/src/core/recent.ts` manages `repodb:recent:v1` (`recordRecent`, `removeRecent`, `listRecent`, capped at 20).
- `client/src/core/keysBackup.ts` configures `z.config({ jitless: true })` (CSP-safe) and exports `exportKeysBackup`, `downloadKeysBackup`, `parseKeysBackup`, `restoreKeysBackup`, and `clearAllBrowserData`.
- Workspace tools in `client/src/core/`:
  - `export.ts`: `toCsv`, `toMarkdown`.
  - `format.ts`: lazy-loaded `formatSql` via `sql-formatter`.
  - `sqlFile.ts`: `toSqlFile`, `fromSqlFile`, `sqlFilename`, `downloadSqlFile`.
  - `badge.ts`: `badgeMarkdown`.
  - `toast.ts` + `useToasts()`: app-wide notification queue (`toast()`, `dismissToast()`), rendered by `ui/Toaster.tsx`.
  - `shortcuts.ts`: single-source `SHORTCUTS` registry, `RUN_KEY`, `isTypingTarget()`.
  - `runner/preload.ts`: `preloadEngine()` warms worker + PGlite `.wasm`/`.data` on hover/focus or dashboard mount.

### Local-only link helpers (`client/src/core/localLink.ts`)
- `encodeLocalLink(input, title): Promise<string>` — Refuses BLOCK secrets (`ApiError` 422), compresses `{ t, s, d, q }` with `CompressionStream('deflate-raw')`, and returns `v1.<base64url>`.
- `decodeLocalLink(fragment): Promise<DecodeLocalLinkResult>` — Stream-decompresses with `DecompressionStream('deflate-raw')`, aborts at `LOCAL_LINK_MAX_BYTES`, validates strict 4-key schema + `MAX_CHARS`, and returns `{ ok: true, title, input, warnings }` or `{ ok: false, reason }`.

## 4. Hard constraints

1. **CSP (`client/csp.ts`):** No inline scripts, no third-party network origins (`connect-src 'self'`), no CDN fonts (`font-src 'self' data:`), avatars only from `https://avatars.githubusercontent.com`.
2. **Lazy PGlite:** `useEngine()` must stay behind a `React.lazy` boundary (`WorkspaceShell`) so `/` never downloads PGlite `.wasm` or the worker script.
3. **No auto-run:** SQL must only execute when the user explicitly clicks Run or presses Ctrl/Cmd+Enter.
4. **One-time keys:** Owner keys are shown once on create/fork/regenerate and never logged.

## 5. The test split

- **Vitest (`client/test/`):** Tests `core/`, `actions/`, `route.ts`, `auth.ts`, `diff`, and golden SQL execution against a real spawned API (`globalSetup.ts`). Independent of markup/styling.
- **Playwright (`client/e2e/`):** Relies on accessible roles and labels (`▶ Run`, `Save & share`, `Save & get link`, `Fork`, `Fork with my edits`, `Save revision`, `Revision message`, `Query SQL`, `Seed SQL`, `Schema SQL`, `Where your SQL runs`, `● Postgres 19`, `Settings`, `History`, `Delete blueprint`, `Delete account`, `Share`, `Blueprint`, `Revisions`). Any redesign must preserve these accessible names or update the E2E specs alongside it.
