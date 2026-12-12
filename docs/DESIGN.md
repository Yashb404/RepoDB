# Design log

A running record of decisions, trade-offs and failure modes. Newest entries go at the bottom of each section.

## Decisions

| # | Decision | Alternatives considered | Why |
|---|---|---|---|
| D1 | Execute SQL only in the browser (PGlite in a Web Worker) | Server-side Postgres sandbox | No server attack surface for SQL; no infrastructure cost; privacy |
| D2 | Capability model (slug = read, owner token = write), no accounts | Login/OAuth | Accounts are out of scope; capabilities are simple to reason about and test |
| D3 | Store `sha256(token)`, compare with `crypto.timingSafeEqual` | bcrypt/argon2 | The token is 32 random bytes (256-bit entropy), so a slow KDF adds nothing; a fast hash is enough to keep plaintext out of the DB |
| D4 | Revision allocation = read max → insert rev+1 → retry on E11000 (max 25, 5–20 ms jitter) → `$max latestRev` | `$inc` counter before insert | A pre-insert counter burns a number whenever the insert later fails (validation, 422, crash), leaving permanent gaps. The unique index is the source of truth. |
| D5 | Allocator retry exhaustion → `409 CONFLICT`; `maxRetries` is injectable so the test can force it (=2) | Unbounded retry | Bounded work per request |
| D6 | Max 200 revisions per blueprint, enforced on write | Unbounded | Matches the read cap on `/revisions`; bounds storage per blueprint |
| D7 | Expiry immutable; TTL index (`expireAfterSeconds: 0`) on every collection **plus** an `expiresAt > now` filter on every route | TTL only | The TTL monitor runs about every 60 s and can lag further, so reads must not depend on it |
| D8 | Revoke = delete the blueprint first, then `deleteMany` children; no transaction | Multi-document transaction | Every read goes through the blueprint, so children become unreachable immediately; crash-orphans are unreachable and expire via TTL |
| D9 | Forks copy SQL and record `forkedFrom {slug, rev}` as a snapshot | Reference the parent's revisions | Fork survives parent deletion |
| D10 | Forks shown as a **count only** | Public fork list; opt-in list | A fork's slug is its read capability; listing forks would leak read access to anyone holding the parent link |
| D11 | Merge = **Proposals**, accept replaces the head with the fork's snapshot as a new revision | 3-way diff3 merge | 3-way merge with conflict UI is a 6h+, fragile feature; accept-replace covers the main workflow. Proposal stores a SQL snapshot so deleting the fork doesn't break it. |
| D12 | Proposal accept: atomic `findOneAndUpdate({status:'open'} → 'accepted')` **before** allocating the revision | Check-then-act | A double-click or two tabs cannot create two revisions |
| D13 | Rate-limit store in MongoDB, fixed buckets: key `${limiter}:${ip}:${floor(now/windowMs)}`, unique `key`, atomic upsert (`$inc count`, `$setOnInsert resetAt`), one retry on first-hit E11000, TTL on `resetAt` for lazy cleanup | In-memory store; Redis | Serverless instances don't share memory; Redis is another service. The bucket number in the key means correctness never depends on TTL timing. |
| D14 | One Vercel project, same origin: static `client/dist` + `api/index.js` exporting the Express app built from `server/dist` (see D23); `/api/(.*)` rewrite before the SPA fallback | Two projects + CORS | No CORS, simpler CSP (`connect-src 'self'`) |
| D15 | Page CSP lives in `vercel.json` headers; helmet covers API responses | helmet only | The CDN serves the SPA HTML, not Express |
| D16 | CSP `style-src 'self' 'unsafe-inline'` | Nonces/hashes | CodeMirror 6 injects styles at runtime; static CDN HTML cannot carry per-request nonces without Edge Middleware. Script, worker and connect stay strict. Risk: CSS injection only, no script execution. |
| D17 | Vite: `optimizeDeps.exclude: ['@electric-sql/pglite']`, `worker.format: 'es'` | Defaults | Pre-bundling breaks PGlite's WASM asset loading; the default `iife` worker format breaks it in production builds. Verified with `vite build && vite preview` as soon as the Worker lands. |
| D18 | Cancel = `worker.terminate()` on our own Worker hosting PGlite | PGliteWorker | Termination is guaranteed by the platform; I found no cancel semantics in PGliteWorker's docs. A fresh instance per run means nothing is lost. |
| D19 | Local-only links use native `CompressionStream('deflate-raw')` + base64url; decompression is streamed and aborted at 128 KB | lz-string | No dependency, and the decompressed-size cap is enforceable (decompression-bomb protection) |
| D20 | Local dev: Vite proxies `/api` to Express | `vercel dev` | Fewer moving parts; the same app code runs in both places |
| D21 | Express 5 + Zod 4 conventions | Express 4 | Express 5 forwards async errors; note `/{*splat}` wildcard syntax and read-only `req.query`. Zod 4: `error` param, `z.flattenError`. TS `strict`. |
| D22 | Pin TypeScript 6.0.3, not the latest 7.x | TS 7 (native compiler) | typescript-eslint 8.75 declares peer `typescript >=4.8.4 <6.1.0`; upgrade once lint tooling supports 7 |
| D23 | Vercel function (`api/index.js`) imports the **compiled** server (`server/dist`); workspace packages export `dist` | Let Vercel compile TS source | One deterministic build (`tsc -b`) for local, CI and Vercel; no reliance on how the Vercel builder resolves `.js`→`.ts` imports across workspaces |
| D24 | `createApp(config)` builds the app without listening or connecting; `server/src/index.ts` (local) and `api/index.js` (Vercel) are thin entries | One file that does everything | Tests and Vercel import the same app; no port binding in tests |
| D25 | ESLint `no-restricted-imports` forbids `client/` from importing `server/` code | Rely on discipline | The client tsconfig doesn't stop `../../server/src/...` imports; the lint rule makes the layering enforced, not assumed |
| D26 | Scanner rules: BLOCK `aws-access-key-id`, `private-key`, `credential-uri`; WARN `jwt`, `high-entropy-token` (generic: fires only if no specific rule hit that line, so a JWT isn't reported twice) | Port gitleaks/trufflehog rule sets | 5 rules I can explain and test; the scanner is a guardrail, not DLP |
| D27 | High-entropy rule: token ≥ 32 chars of base64 alphabet, not hex/UUID, mixes lower+upper+digit, Shannon entropy ≥ 4.0 bits/char | Entropy only; higher threshold | **Measured** (10,000 random 32-char base64url tokens): min 4.02, p1 4.22, median 4.56, 0 below 4.0. **But** long camelCase identifiers with a digit score 4.10–4.52, so they get flagged. Accepted because the rule is WARN-only and SQL identifiers are usually snake_case (flagged: 0 of 1,000 realistic seed rows). Listed as a known limitation. |
| D28 | Field over its character limit → 400 `VALIDATION_ERROR` (Zod); only a body over 128 KB → 413 | 413 for both | The parser rejects oversize bodies before any code runs; field limits are ordinary validation with per-field messages |
| D29 | A malformed slug returns the same 404 as an unknown one | 400 for bad format | Callers can't distinguish "invalid" from "doesn't exist" |
| D30 | `Cache-Control: no-store` on every `/api` response | Per-route caching | The create response carries the owner token; deletes and expiry must take effect immediately, with no stale copies in caches |
| D31 | Keep the global `sanitizeFilter`, and wrap our own operators in `mongoose.trusted()` (one `notExpired()` helper) | Drop `sanitizeFilter` and rely on Zod | Two independent layers against operator injection. Mutation check proves the layer is live: removing `trusted()` makes our own `$gt` inert and 5 tests fail. |
| D32 | Create = insert blueprint (retry ≤ 3 on slug E11000) → insert revision 1 → on failure delete the blueprint | Transaction | No replica-set requirement; the compensation keeps "every blueprint has rev 1". Gap: the compensation path has no test (forcing the second insert to fail needs a fault hook). |
| D33 | Auth order: missing/malformed Bearer → 401 (before any DB read) → blueprint not found/expired → 404 → token mismatch → 403 | Check token first against the DB | 401 depends only on the request, so it leaks nothing; 404 vs 403 reveals existence, but the slug already grants read access |
| D34 | Revision limit reached → 409 `CONFLICT` with "fork it to continue" | 400 | It is a state conflict, not a malformed request; the same request was valid earlier |
| D35 | Fork = read through `getBlueprint` (same 404/expiry rules) → `createBlueprint` with `forkedFrom` → `$inc` parent `forkCount` | Copy documents directly | Reuses the create path, so forks are scanned, validated and get a fresh token exactly like new blueprints. `forkCount` is display-only and best-effort. |
| D36 | Allocator dependencies (`maxRetries`, `readLatestRev`) are injectable | Test seams via mocks | Lets tests force "always loses the race" and "slow writer finishes late" deterministically against the real database |
| D37 | `.vercelignore` excludes `.env*` (except `.env.example`), `dist`, `*.tsbuildinfo`, `node_modules`, `.vercel`, `.code0`; the build runs `tsc -b --force` | Rely on `.gitignore` | **Found on the first deploy:** the Vercel CLI uploaded gitignored files, including `.env` and stale `dist/` + `tsbuildinfo`. The cached build info made `tsc -b` skip compiling, so production ran old code. `--force` makes the production build ignore any incremental state. |
| D38 | Presets live in `client/src/presets.ts`; golden tests in `client/test/` run them through the same `runScript` the browser worker uses | A `packages/fixtures` workspace | Only the client and its tests consume presets, so a package would add a build step for nothing. Running the real `runScript` in Node PGlite means the tests exercise the browser code path, not a copy. |
| D39 | One Web Worker per run, each with its own PGlite; a spare worker boots in the background so Run starts instantly; after the run (or Stop) the worker is terminated | One long-lived PGlite reset between runs | "Fresh database every run" holds by construction (nothing to reset). Stop = `worker.terminate()`, which works even mid-query, because Postgres can't refuse it. Cost: one boot per run, hidden by the spare. |
| D40 | int8 values are kept as Postgres text (custom parser for oid 20) | PGlite default (JS number) | Found by probing: the default turns `9007199254740993::bigint` into `…992`. A golden test pins this. numeric already arrives as text. |
| D41 | The worker formats every value to a display string, capped at 1,000 rows per result set, 1,000 characters per cell and 20 result sets | Send raw values to the UI | Only strings cross `postMessage`, React renders them as escaped text, and a huge result can't freeze the tab. The real totals are reported, so the UI says "showing 1,000 of 5,000". |
| D42 | Results with no command and no columns (comment-only or empty query) are dropped | Show them | Postgres answers an empty query with an "empty query" message, not a statement; showing it as "Statement 1 · ok" would be noise. |
| D43 | Rate limiting is our own ~40-line middleware (`middleware/rateLimit.ts`) on the D13 bucket design, **not** the `express-rate-limit` library | `express-rate-limit` with a custom MongoDB store | The library keeps its own rolling windows and calls a store interface, so our fixed-bucket key would need an adapter layer. The whole limiter is one upsert, easier to explain and test, and it drops a dependency. Cost: we write the `RateLimit-*` and `Retry-After` headers ourselves. |
| D44 | Mounted on `/api/blueprints` only, before body parsing; `/api/health` is unlimited; reads (GET/HEAD) 300 and writes 30 per 10 min per IP; requests that fail validation still count | Limit after validation; limit everything | Cheap rejection of floods before reading bodies; junk requests are not free. Health stays open for monitoring. |
| D45 | The client IP is `req.ip` with `trust proxy = 1`: Express takes the rightmost `X-Forwarded-For` entry, so addresses a client prepends are ignored | Read the header ourselves | Verified on Vercel (req.ip equals the caller's public IP); a test sends spoofed prefixes and shows they share one budget |
| D46 | Every `/api/blueprints` request awaits the cached `connectDb()` before anything else | Connect once at startup | **Bug found while building slice B:** only `/api/health` opened the connection, so the first write on a cold Vercel instance (or local dev) failed with a 500. On serverless there is no reliable "startup". The promise is cached per instance (D-db), so the cost after the first request is one resolved await. Regression test: `connection.test.ts`. |
| D47 | Client routing is ~25 lines (`route.ts`: `pushState` + `popstate` + `useSyncExternalStore`) | react-router | Two pages (`/`, `/b/:slug`). A router library would be more code to explain than it saves. Links stay real `<a href>`, so open-in-new-tab works. |
| D48 | Owner tokens stored in `localStorage` (`repodb:owned:v1`), parsed defensively (malformed or tampered entries are dropped) | Cookies; session only | No accounts, so the browser is the only place to keep the token. Shown once in a share panel with a copy button; the server can't show it again. XSS risk accepted and listed in Known limitations. |
| D49 | Fork with unsaved edits = fork the shown revision, then save the edits as revision 2 of the fork with the new token | Fork only the stored revision (edits lost); a create endpoint that takes `forkedFrom` | Matches GitHub's fork-then-commit, keeps the API unchanged, and keeps the parent snapshot honest. The edits are scanned *before* forking, so a refused edit can't leave a half-done fork. |
| D50 | The client runs the same scanner before upload and disables Save on a BLOCK finding; the server still enforces | Server-only | The user hears about a secret before it leaves the browser. The client check is a convenience, the server's 422 is the guarantee. |
| D51 | E2E tests run against `vite preview` proxying `/api` to the real Express app on a real mongod (`server/test/e2e-server.ts`) | Mock the API in the browser | No mocks, and it exercises the production client build, the proxy and the real database in one go |
| D52 | Production CSP in `client/csp.ts` (shared by `vite preview` and `vercel.json`) omits `'unsafe-eval'` and `worker-src blob:`, allows `font-src 'self' data:` for Vite-inlined font subsets, and keeps `style-src 'self' 'unsafe-inline'` | Add `'unsafe-eval'` for PGlite's build warning, or nonces for styles | Verified experimentally under `vite preview`: all 3 presets, Stop, save, open, and fork run with zero CSP violations without `'unsafe-eval'` or `blob:` workers. Static CDN HTML cannot carry per-request nonces, so CodeMirror's runtime `<style>` injection requires `'unsafe-inline'` on `style-src`. |
| D53 | Optional GitHub accounts layered on top of capability tokens; when `GITHUB_CLIENT_ID`/`SECRET` are unset, sign-in is off and anonymous mode works identically | Require accounts for all saves | Reviewers can run the app with zero OAuth setup; anonymous saves keep working and can be claimed later via owner key. |
| D54 | Authorization code flow with PKCE (`S256`) and `state` compared with `timingSafeEqual` | Plain OAuth without PKCE | Prevents authorization code interception and login CSRF. |
| D55 | Discard the GitHub `access_token` immediately after fetching `/user`; never store it | Store token for future API calls | Eliminates token-at-rest blast radius; we only need identity at sign-in. |
| D56 | Request zero OAuth scopes (public profile only) | Request `read:user` or `user:email` | Least privilege: only `id`, `login`, `name`, and `avatar_url` are needed. |
| D57 | Session (`__Host-repodb_session` on HTTPS, `repodb_session` on HTTP) and OAuth cookies use `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` on HTTPS; `*.vercel.app` is on the Public Suffix List so sibling apps cannot set cookies for our host; `parseCookies` is a 15-line RFC-6265 parser | Add `cookie` npm package or store session in `localStorage` | `HttpOnly` blocks XSS from stealing sessions; `__Host-` prevents domain-wide cookie injection on HTTPS; inline `parseCookies` avoids an extra dependency without `.d.ts`. |
| D58 | Two-layer CSRF protection: `SameSite=Lax` cookies + `middleware/sameOrigin.ts` requiring matching `Origin` (or `Sec-Fetch-Site: same-origin` when `Origin` is absent) on unsafe methods carrying the session cookie | Rely on `SameSite=Lax` alone or add CSRF tokens | `Origin`/`Sec-Fetch-Site` check blocks cross-site form/fetch mutations without extra client state; Bearer-only requests are unaffected. |
| D59 | `returnTo` validated against strict allow-list `isSafeReturnPath` on both `start` and `callback` | Allow any relative path starting with `/` | Prevents open redirects (`//evil.com`, `/\evil.com`, encoded slashes) even if the cookie is tampered with. |
| D60 | Fixed 14-day session TTL (`SESSION_TTL_MS`), not sliding | Sliding expiry on every request | Simpler, predictable bound on stolen cookies, and avoids a DB write on every read. |
| D61 | GitHub URLs (`authorizeUrl`, `tokenUrl`, `apiUrl`) come only from `AppOptions.github` (never env); tests run a real local `node:http` `fakeGitHub.ts` at the network boundary | Read URLs from env or mock `fetch` | Production cannot be misconfigured to leak codes/tokens; `fakeGitHub.ts` tests real HTTP, redirects, form bodies, and timeouts without mocking any of our code. |
| D62 | Product IA (`/`, `/new`, `/b/:slug` SQL/History/Settings tabs, `/me`, `/settings`), neutral `client/src/ui/` blocks, and `React.lazy` `WorkspaceShell` | Keep everything on `/` | `/` loads `258.71 kB` JS (`80.25 kB` gzip) with zero PGlite WASM/worker requests (down from `690.74 kB` / `223.24 kB` gzip). |
| D63 | Shared `@repodb/contract` workspace package + headless `client/src/core/` folder (actions, hooks, API, runner) separated from render-only `pages/` and `ui/`, enforced by ESLint `no-restricted-imports` | Separate `@repodb/core` workspace package or keep logic inside pages | Bundling a Web Worker plus PGlite from a linked workspace package is a Vite/Rolldown build risk; keeping `core/` inside `client/src/` avoids build issues while ESLint and `boundaries.test.ts` enforce the exact same isolation. |
| D64 | Revision diff computed client-side via `diff` (`structuredPatch`) into a UI-agnostic `FieldDiff[]` / `Hunk[]` shape (`oldNo`, `newNo`, `kind`) | Server-side `/compare` endpoint | The server never needs diffs, fetching two revisions in parallel reuses `GET /api/blueprints/:slug?rev=N`, and the `Hunk` shape supports both unified and side-by-side rendering without touching `core/`. |
| D65 | Proposals store a frozen SQL snapshot, are private to the parent owner and the proposing fork's owner, only direct forks may propose, and `accept` atomically flips `open → accepted` before `appendRevision` (reverting to `open` on failure) | 3-way merge, public proposal lists, or multi-doc transactions | SQL schemas/seeds don't 3-way merge cleanly; privacy prevents slug/fork leaks; atomic `findOneAndUpdate` avoids transactions (same reasoning as D32). Failure mode: a process crash between `accepted` and `appendRevision` leaves `acceptedRev: null` ("accepted, no revision recorded"); the fork owner can re-propose. |
| D66 | Local-only links (`/local#v1.<payload>`) compress `{ t, s, d, q }` JSON with native `CompressionStream('deflate-raw')` + base64url in the URL `#fragment` | `lz-string`, `pako`, or query-string `?sql=` | Browsers never send `#fragment` to servers; native `CompressionStream('deflate-raw')` is Baseline Widely Available (Chrome 80+, Firefox 113+, Safari 16.4+, Node 18+; verified via MDN) with zero bundle overhead. |
| D67 | `decodeLocalLink` reads `DecompressionStream('deflate-raw')` chunk-by-chunk and cancels immediately when output exceeds `LOCAL_LINK_MAX_BYTES` (`128 * 1024`), then validates strict 4-key JSON schema and `MAX_CHARS` limits | `new Response(stream).text()` before checking size | Prevents decompression bombs (e.g. a 50 KB payload expanding to 50 MB) from exhausting tab memory. |
| D68 | `/local` never auto-runs SQL on load, refuses to encode BLOCK secrets, displays scanner findings on decode, and warns when URL length > 8,000 chars | Auto-run on open or strip `#fragment` | Auto-running untrusted SQL in a link violates user consent; stripping `#fragment` would break refresh/copying. |
| D69 | Redesign tokens: semantic CSS variables (`--bg`, `--surface*`, `--border*`, `--fg*`, `--brand*`, `--ok/warn/danger`, `--code-*`) switched by `<html data-theme>`, mapped to Tailwind through `@theme inline`; Supabase-like neutral greys with a `#3ecf8e` accent; Geist + Geist Mono, self-hosted via `@fontsource-variable` | A Tailwind `dark:` variant on every class; a component library (shadcn, Radix themes) | One set of class names works in both themes, so components never branch on the theme. Self-hosted fonts keep the CSP's `font-src 'self'`. No component library: the `ui/` blocks are small enough to read in an interview. |
| D70 | Theme choice `system` / `light` / `dark`, stored in `localStorage` (`repodb:theme:v1`), applied before first paint by `public/theme.js`, then owned by `core/theme.ts` + `useTheme` | Inline `<script>` in `index.html`; apply after React mounts | The CSP forbids inline scripts, and applying after mount flashes the wrong theme. A plain same-origin file satisfies `script-src 'self'`. |
| D71 | App shell: a 240px sidebar (collapsible to an icon rail, remembered; a drawer below 1024px) + 48px top bar for every app page; public pages get a top nav only. The drawer is tied to the route it was opened on, so any navigation closes it without an effect | Top header only (old layout); close the drawer in a `useEffect` on route change | A sidebar gives the GitHub/Supabase "app" feel and room for account + theme controls. Deriving "open" from the route avoids a setState-in-effect (flagged by `react-hooks` lint) and an extra render. |
| D72 | SQL workbench: a file list (`schema.sql`, `seed.sql`, `query.sql`) beside one large editor, Run in the editor toolbar, results below with a drag/keyboard `ResizeHandle` (height remembered) and a maximize toggle. All three CodeMirror editors stay mounted; inactive ones are `visibility:hidden` | Four equal panels (old); unmount inactive editors; a split-pane library | The editor gets most of the screen. Keeping editors mounted preserves each file's undo history, and `visibility:hidden` (not `display:none`) lets CodeMirror measure itself. The splitter is ~60 lines with ARIA `separator` semantics, so no dependency. |
| D73 | Results show every result set stacked in one scrolling `<section>` (sticky statement header, row numbers, `NULL` styled), not one tab per statement | Tabs per result set | EXPLAIN ANALYZE comparisons (seq scan vs index) need both plans visible at once, and a browser test asserts both. |
| D74 | `BlueprintPage` (641 lines) split into `pages/blueprint/`: page (hooks + routing), header, and one file per tab (`CodeTab`, `HistoryTab`, `CompareTab`, `ProposalsTab`, `SettingsTab`) plus `ProposeDialog`. Hooks used by one tab live in that tab (`useCompare`, `useProposal`) | Keep one file | Small files are easier to restyle and explain. Hooks that feed tab labels or several tabs (`useBlueprint`, `useRevisions`, `useProposals`) stay in the page. |
| D75 | Dashboard numbers are only real counts derived from `/api/me/blueprints` (blueprints, sum of `latestRev`, sum of `forkCount`, expiring within 24 h); no charts, deltas or activity feed | Mood-board style charts | There is no time-series data, and invented numbers would be a false claim. |
| D76 | Public site is three separate pages (`/`, `/how-it-works`, `/security`) in a shared `PublicLayout`, eagerly bundled but free of PGlite | One long landing page | The user asked for separate pages; each page has one job. Keeping PGlite out of public pages keeps `/` light (checked by a browser test). |

## Failure modes

| Failure | Effect | Handling |
|---|---|---|
| Mongo unreachable | API 500s | `INTERNAL` error shape, `/api/health` reports it; client shows a retryable error; running SQL still works offline |
| TTL monitor lag | Expired docs still in the DB briefly | Read-time filter on every route (D7) |
| Crash mid-revoke | Orphaned revisions | Unreachable; TTL removes them (D8) |
| Crash between revision insert and `$max latestRev` | Latest view shows the previous revision | The revision exists and is reachable via `?rev=N`; the next save's `$max` corrects `latestRev` |
| Allocator contention | Retries | Bounded with jitter, then 409 (D4, D5) |
| Slug collision | Insert fails E11000 on `slug` | Regenerate and retry, bounded |
| Runaway query in tab | Tab busy | Cancel terminates the Worker (D18) |
| Huge result set | UI freeze | Row and cell display caps |
| Cold start on Vercel | First request slow | Connection promise cached at module scope |

## Open items to verify (VERIFY BEFORE USE)
- [x] PGlite's bundle contains direct `eval` calls (Vite build warning). Verified 2026-12-11: production build + CSP header without `'unsafe-eval'` runs all 3 presets, Stop, save, open, and fork with zero `securitypolicyviolation` events (`client/e2e/csp.spec.ts`).

- [x] Vercel `/api/(.*)` rewrite keeps the original path for Express routing. Verified 2026-12-11: unknown `/api/nope` returns our 404 shape; `/api/blueprints/:slug` routes correctly.
- [x] `req.ip` on Vercel with `trust proxy = 1`. Verified 2026-12-11: equal to the caller's public IP (checked against api.ipify.org at the same moment). Temporary probe removed.
- [x] Workspace package (`packages/scanner`) bundles into the Vercel function. Verified: live `/api/health` reports `scannerRules: 5`.
- [x] Deep SPA route `/b/test` serves `index.html`. Verified: 200 `text/html`.
- [x] `worker-src blob:` is not needed by the production build; `worker-src 'self'` passes all E2E tests with zero violations.
- [x] PGlite asset loading under the production CSP (`font-src 'self' data:` needed for Vite-inlined woff2 font subsets; `.wasm` and `.data` load under `'self'`). Verified 2026-12-11 via `client/e2e/csp.spec.ts`.
- [ ] "I found no…" related-work claim re-checked before submission

## Mutation checks (deliberate breaks → the test that must fail)

| Break | Caught by | Last run |
|---|---|---|
| Remove `req.headers.authorization` from log redaction | `http-contract › never writes the Authorization header to the logs` | 2026-12-11 ✔ |
| Remove `immutable: true` from `blueprints.expiresAt` | `models › expiresAt cannot be changed after creation` | 2026-12-11 ✔ |
| Drop `unique` from `revisions {blueprintId, rev}` | `models › revisions index` + `duplicate revision number` | 2026-12-11 ✔ |
| Trust a client-supplied `X-Request-Id` | `http-contract › ignores a client-supplied request id` | 2026-12-11 ✔ |
| Remove `helmet()` | `http-contract › sets helmet headers` | 2026-12-11 ✔ |
| Drop read-time expiry on blueprint lookup | `blueprints › identical 404` (expired case) | 2026-12-11 ✔ |
| Drop read-time expiry on revision lookup | `blueprints › revision gone once its expiresAt passed` | 2026-12-11 ✔ |
| Drop `trusted()` around our `$gt` | 5 tests (all reads return 404) | 2026-12-11 ✔ |
| Skip the scanner on create | `422 SECRET_DETECTED`, `WARN stored` | 2026-12-11 ✔ |
| Add `ownerTokenHash` to the GET response | `GET › without any owner secret` | 2026-12-11 ✔ |
| `z.object` instead of `z.strictObject` | `rejects unknown field` | 2026-12-11 ✔ |
| No retry on E11000 in the allocator | `20 parallel saves`, `slow writer` | 2026-12-11 ✔ |
| `$set` instead of `$max` for `latestRev` | `slow writer finishing late` (20 parallel saves alone did **not** catch it; deterministic test added) | 2026-12-11 ✔ |
| Drop unique `{blueprintId, rev}` | 4 tests incl. `20 parallel saves` | 2026-12-11 ✔ |
| Skip the owner-token check | 3 tests (403 cases) | 2026-12-11 ✔ |
| Skip deleting revisions on revoke | `hard-deletes … no orphans` | 2026-12-11 ✔ |
| Fork without `forkedFrom` | 3 fork tests | 2026-12-11 ✔ |
| Rate limiter: key without the window number | `stores one counter per IP and window`, `starts a fresh budget in the next window` | 2026-12-11 ✔ |
| Rate limiter: key without the IP | `gives every client IP its own budget`, `stores one counter…` | 2026-12-11 ✔ |
| Rate limiter: `$set` instead of `$inc` | 11 tests | 2026-12-11 ✔ |
| Rate limiter: one shared read/write budget | 3 tests | 2026-12-11 ✔ |
| Rate limiter not mounted | 12 tests | 2026-12-11 ✔ |
| Rate limiter: no retry on E11000 | **not caught.** 60 simultaneous first hits never reach it: MongoDB itself retries a simple upsert that loses a unique-key race (from memory, not checked against the server docs). The retry stays as a three-line safeguard; no test covers it. | 2026-12-11 ✘ gap |
| Remove the connect middleware | `a write as the very first request on a cold instance succeeds` (fails with 500) | 2026-12-11 ✔ |
| Client scanner returns no findings | E2E `the scanner blocks a secret before it is uploaded` | 2026-12-11 ✔ |
| Owner controls shown to everyone | E2E `save shows the link and owner token once…` (stranger sees no Delete) | 2026-12-11 ✔ |
| Fork drops unsaved edits | E2E `anyone can fork; edits … become revision 2` | 2026-12-11 ✔ |
| Relax `connect-src` from `'self'` to `*` (removing `connect-src` alone falls back to `default-src 'self'`) | E2E `csp › blocks outbound fetch with connect-src` | 2026-12-11 ✔ |
| Skip the OAuth `state` comparison in callback | `auth › handles failure cases cleanly` (state mismatch) | 2026-12-11 ✔ |
| Drop `code_verifier` from GitHub token exchange | `github › exchanges code with verifier` + `auth › creates user...` | 2026-12-11 ✔ |
| Store plaintext session token instead of `hashToken` | `auth › creates user, stores only hashed session token` | 2026-12-11 ✔ |
| Remove `notExpired()` from `sessionMiddleware` | `auth › returns user: null for expired session` | 2026-12-11 ✔ |
| Remove `sameOrigin` CSRF middleware | `auth › blocks cross-site session writes` | 2026-12-11 ✔ |
| `isSafeReturnPath` always returns `true` | `github › rejects open redirects` + `auth › sanitizes unsafe returnTo to /` | 2026-12-11 ✔ |
| Remove `ownerUserId: null` guard in `claimBlueprint` | `account-ownership › concurrent claims by two users` + `another user with the correct token -> 409` | 2026-12-11 ✔ |
| Remove callback query redaction in `pinoHttp` | `auth › never logs session cookies, OAuth codes, states...` | 2026-12-11 ✔ |
| Remove `httpOnly: true` from session cookie | `auth › redirects to GitHub with PKCE S256 and sets httpOnly oauth cookie` (cookie options) | 2026-12-11 ✔ |
| Owner check in `loadOwnedBlueprint` accepts any session | `account-ownership › Bob's session -> 403` | 2026-12-11 ✔ |
| Expose `ownerUserId` in `GET /api/blueprints/:slug` | `account-ownership › ownerUserId never appears in raw JSON` | 2026-12-11 ✔ |
| Key regeneration keeps the old `ownerTokenHash` | `key-and-attribution › Old key fails, new key works` | 2026-12-11 ✔ |
| Allow `90d` expiry anonymously | `key-and-attribution › rejects anonymous with 400` | 2026-12-11 ✔ |
| Expose `author` when `showAuthor` is `false` | `key-and-attribution › Off by default` | 2026-12-11 ✔ |
| Landing page imports `useEngine` statically | E2E `accounts › landing loads without PGlite wasm or worker requests` | 2026-12-11 ✔ |
| Rename `forkCount` in `BlueprintView` (`@repodb/contract`) | `npm run typecheck` fails in both server and client | 2026-12-11 ✔ |
| Drop `history` from `RETURN_TO_PATTERN` | `contract › every path builder output ... matches RETURN_TO_PATTERN` | 2026-12-11 ✔ |
| Import `ui/Button` from `core/hooks/useBlueprint.ts` | `npm run lint` (`no-restricted-imports`) | 2026-12-11 ✔ |
| Call `api.get` inside `BlueprintPage.tsx` | `npm run lint` (`no-restricted-imports`) | 2026-12-11 ✔ |
| Add `client/src/core/x.tsx` | `boundaries › contains zero .tsx files (headless core)` | 2026-12-11 ✔ |
| Drop `status: 'open'` from `acceptProposal` filter | `proposals › concurrency: 10 parallel accepts yield one 200 and nine 409s` | 2026-12-11 ✔ |
| Skip direct-fork check in `createProposal` | `proposals › rejects non-direct forks (fork-of-fork) and unrelated blueprints with 400` | 2026-12-11 ✔ |
| Skip revert to `open` on `appendRevision` failure in `acceptProposal` | `proposals › accept at 200-revision cap returns 409 and reverts proposal to open` | 2026-12-11 ✔ |
| Allow fork key to accept on parent | `proposals › auth matrix: strangers, wrong keys, and unrelated sessions are rejected with 401/403` | 2026-12-11 ✔ |
| Don't delete proposals in `deleteBlueprint` | `proposals › expiry, parent delete (zero orphans), NoSQL injection, and log redaction` | 2026-12-11 ✔ |
| `getProposal` checks existence before auth (404 vs 403 lets strangers count proposals) | `proposals › auth matrix…` (existing #1 and missing #99 give the same 403) | 2026-12-11 ✔ |
| `useCompare` returns the previous diff while new revisions load | E2E `compare › compares two revisions…` (fetches held: old diff must not show) | 2026-12-11 ✔ |
| Link banner counts every local slug, not just unlinked ones | E2E `accounts › sign-in, claim anonymous blueprint…` (no banner after Link all) | 2026-12-11 ✔ |
| Remove `total > LOCAL_LINK_MAX_BYTES` check in `decodeLocalLink` | `localLink › aborts a 50 MB compression bomb quickly with too-large` | 2026-12-11 ✔ |
| Skip BLOCK secret check in `encodeLocalLink` | `localLink › refuses to encode a BLOCK secret` | 2026-12-11 ✔ |
| Auto-run SQL on `/local` mount | E2E `local-link › encodes SQL into #fragment, decodes in a fresh context without auto-running or sending SQL to the server` | 2026-12-11 ✔ |
