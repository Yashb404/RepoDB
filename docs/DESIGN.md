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

## Failure modes

| Failure | Effect | Handling |
|---|---|---|
| Mongo unreachable | API 500s | `INTERNAL` error shape, `/api/health` reports it; client shows a retryable error; running SQL still works offline |
| TTL monitor lag | Expired docs still in the DB briefly | Read-time filter on every route (D7) |
| Crash mid-revoke | Orphaned revisions | Unreachable; TTL removes them (D8) |
| Allocator contention | Retries | Bounded with jitter, then 409 (D4, D5) |
| Slug collision | Insert fails E11000 on `slug` | Regenerate and retry, bounded |
| Runaway query in tab | Tab busy | Cancel terminates the Worker (D18) |
| Huge result set | UI freeze | Row and cell display caps |
| Cold start on Vercel | First request slow | Connection promise cached at module scope |

## Open items to verify (VERIFY BEFORE USE)

- [ ] Vercel `/api/(.*)` rewrite keeps the original path for Express routing (hour-1 spike)
- [ ] `req.ip` on Vercel with `trust proxy = 1` (hour-1 spike)
- [ ] Workspace package (`packages/scanner`) bundles into the Vercel function (hour-1 spike)
- [ ] Deep SPA route `/b/test` serves `index.html` (hour-1 spike)
- [ ] Whether `worker-src blob:` is actually needed by the production build; drop it if not
- [ ] PGlite exact version, its asset loading under the production CSP
- [ ] "I found no…" related-work claim re-checked before submission

## Mutation checks (deliberate breaks → the test that must fail)

| Break | Caught by | Last run |
|---|---|---|
| Remove `req.headers.authorization` from log redaction | `http-contract › never writes the Authorization header to the logs` | 2026-12-11 ✔ |
| Remove `immutable: true` from `blueprints.expiresAt` | `models › expiresAt cannot be changed after creation` | 2026-12-11 ✔ |
| Drop `unique` from `revisions {blueprintId, rev}` | `models › revisions index` + `duplicate revision number` | 2026-12-11 ✔ |
| Trust a client-supplied `X-Request-Id` | `http-contract › ignores a client-supplied request id` | 2026-12-11 ✔ |
| Remove `helmet()` | `http-contract › sets helmet headers` | 2026-12-11 ✔ |
