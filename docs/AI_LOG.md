# AI development log

One entry per real development activity. Fill in each field from what actually happened, including what was rejected.

---

## Entry 1: Workspace dependency graph review (M0)

- **Date / hour:** 2026-12-10, day 1, hour 1
- **Task:** Check that the monorepo layering matches the design before building features on it.
- **Files / packages in scope:** `packages/scanner`, `server/`, `client/`, `api/`, root configs, `docs/DESIGN.md`, `README.md`
- **What I asked:** Map the workspace dependency graph across `packages/scanner`, `server`, `client` and `api`. Does anything in `client` import server code? Does `api/index.js` depend on build output?
- **What it returned (summary of the pasted output):**
  - Graph: `scanner` (no deps) → `server` (depends on `@repodb/scanner`, tsconfig reference so `tsc -b` builds scanner first) → `api/index.js` (imports `../server/dist/app.js` and `config.js`). `client` imports neither server code nor the scanner yet.
  - `api/index.js` **does** depend on build output; the root `build` script compiles scanner and server before the client, and Vercel's `buildCommand` runs it.
  - Docs drift: DESIGN D14 still named `api/index.ts`; README M0 status didn't reflect the skeleton; `packages/fixtures` is listed but not created yet (intended, M1).
  - Risk: client isolation is "by discipline, not by typecheck"; suggested an ESLint `no-restricted-imports` rule or a CI grep.
  - It then submitted a plan with a 22-task tree across 5 phases (Phase 1: run M0 checks, check the Vercel spikes, enforce the graph, sync the docs; Phases 2–5 mirror milestones M1–M4). After approval it may only run lint, typecheck, test, build and `npm audit`.
  - Staleness: its snapshot predates the scanner slice, so it still describes `RULES` as empty and plans the scanner rules as future Task 2.7.
  - Process notes: it reported no indexed repositories for the org (worked from the local checkout); the first scope question came back garbled; it mistakenly wrote a shell heredoc instead of calling its plan-submit tool and then corrected itself. It listed verification commands but did not run them.
- **What I verified, and how:**
  - `grep -rnE "from ['\"](\.\./)+server|@repodb/server" client/src` → no matches (claim correct).
  - Moved `server/dist` away and ran `node -e "import('./api/index.js')"` → `ERR_MODULE_NOT_FOUND` (claim correct: the entry needs the build).
  - `npm run lint`, `npm run typecheck`, `npm test` (3 files, 6 tests passing), `npm run build` → all green.
  - Checked D14 in `docs/DESIGN.md` → it did say `api/index.ts` (claim correct).
  - Checked `client/tsconfig.json`: nothing prevents `import '../../server/src/app.js'` (claim correct).
- **What I changed or rejected, and why:**
  - Adopted: ESLint `no-restricted-imports` for `client/**` (DESIGN D25). Proved it fires with a throwaway probe import, then removed the probe.
  - Adopted: fixed D14 wording; README status changed to "M0 in progress".
  - Kept as-is: M0 checkboxes stay unchecked until the Vercel deploy is verified (the skeleton existing is not the gate).
  - Rejected: its mention of a `vercel dev` run as a verification path. We use the Vite `/api` proxy locally (DESIGN D20); Vercel-specific behaviour is verified on a real deploy.
- **Outcome:** Mostly confirmation rather than discovery. All five claims I could check against the code were correct, and two produced real changes: the lint rule that stops `client/` importing server code (D25), and the corrected D14 and README status. It found nothing I hadn't already designed, and its task tree was already stale: the M0 checks it proposed running had passed before it finished, and it didn't know the scanner rules existed. Its repository index was empty ("no indexed repositories"), so its graph came from reading the local checkout, which is the same thing `grep` and `npm ls` give. Useful as a second opinion on layering; not yet shown to add anything beyond a manual review.

---

## Entry 2: Phase 1 verification run (M0 checks and Vercel spike items)

- **Date / hour:** 2026-12-11, day 1, hour ~3
- **Task:** Run the approved Phase 1 plan: M0 checks, then the Vercel spike items that can be checked without a deploy.
- **Files / packages in scope:** whole repo; `api/index.js`, `vercel.json`, `client/dist`
- **What I asked:** Run the Phase 1 tasks from the plan I approved in its panel (run lint, typecheck, test, build; check the spike items; enforce the workspace graph; sync the docs).
- **What it returned (summary of the pasted panel output; the start of its transcript, 11,389 earlier entries, was not visible to me):**
  - Task 1.1 marked done. It committed `9617b8f` on `main`, authored under my git identity with a `Co-authored-by: Code-Zero` trailer. The commit contains only `.code0/tasks/<id>.md`, a 17-line tracking note listing the four tasks.
  - It ran the built API entry without MongoDB and reported `/api/health` → `503 {"status":"degraded","db":"down","scannerRules":5}` and a 404 for unknown API paths, concluding "route wiring and the workspace scanner bundle are proven".
  - It judged a `trust proxy` check low value (it would test Express, not the project).
  - It tried to test the deep SPA route `/b/test` with `vite preview` and then with `python3 -m http.server`, and noted itself that the latter is not a real SPA-fallback test. Several of its attempts to background a process were killed by shell timeouts; two further attempts were blocked by its permission layer and I declined them.
  - It was running on a free OpenRouter model, with 41 of 50 daily requests used at the time of the paste.
- **What I verified, and how:**
  - `git show --stat 9617b8f`: one added file, no source changes (claim about "fix failures" is moot: nothing needed fixing).
  - Rebuilt and ran `api/index.js` with an unreachable `MONGODB_URI`: `/api/health` → 503 with `scannerRules: 5` after a 5 s server-selection timeout; `/api/nope` → 404 in the standard error shape. Matches its report. This also confirms the 5 rules reached the server through `@repodb/scanner`.
  - `pgrep` for stray `vite preview` processes: none left running.
- **What I changed or rejected, and why:**
  - Rejected as evidence for the spike list: its `vite preview` / `http.server` attempts. Vite's preview server has its own fallback, so they say nothing about Vercel's `vercel.json` rewrite. Spike items for rewrite path, `req.ip`, and `/b/test` stay open in DESIGN.md until a real Vercel deploy.
  - Agreed with: skipping a standalone `req.ip` test, since the real check belongs on the deployed URL.
  - Kept: the `.code0/` note is committed; it is small and shows the tool's trail. Decide before submission whether to keep or delete it.
  - Process rule adopted: work on a throwaway branch and read `git diff main` after each Code0 run, because this run committed to `main` unprompted.
- **Outcome:** Low value for this task. The checks it ran had already passed, the one new fact (`scannerRules: 5` through the built entry) was independently reproduced in a minute, and its remaining attempts did not settle any open spike. The useful findings were about the tool itself: it commits to the current branch under my identity, it works within a small free-tier request budget, and its repository index and graph views were empty. Its permission gate did stop two commands I would have wanted to review.

---

## Entry 3: Dependency graph and function inventory (after the blueprint API slice)

- **Date / hour:** 2026-12-11, day 1, hour ~5
- **Task:** Get an independent map of modules, functions and their callers once the first API slice existed, to spot dead code and layering mistakes.
- **Files / packages in scope:** whole working tree, including uncommitted work
- **What I asked:** "Create graph and functions for the current codebase."
- **What it returned (summary of the pasted output):**
  - Its graph tool again reported the repo as "not an indexed repository", so it built the map with `find` and `grep` over the checkout.
  - A package table (scanner has no workspace deps; server depends on scanner; client depends on neither; `api/index.js` imports compiled `server/dist`).
  - Import edges inside `server/src` following routes → controllers → services → models, and a function list with file:line and callers.
  - Gaps: `tokenMatches` has no caller yet; `hasBlocking` and `disconnectDb` are used only by tests; the client doesn't import the scanner yet.
  - Used 47 of its 50 free daily model requests by the end of this run.
- **What I verified, and how:**
  - `grep -rn "@repodb/scanner" server/src`: only `routes/health.ts` (RULES) and `services/blueprints.ts` (`scan`).
  - `grep -rnw "tokenMatches|hasBlocking|disconnectDb"` over `server/src`, `packages/scanner/src` and `client/src`: no callers outside their definitions (tests aside).
  - `grep -n "^import"` on `schemas.ts` and `services/blueprints.ts`, and spot-checked its line numbers for `scan`, `shannonEntropy`, `RULES` and the four capability functions.
- **Claims, checked:**
  | Claim | Verdict |
  |---|---|
  | Layering routes → controllers → services → models, no controller touches a model | Correct |
  | `client/` imports nothing from server or scanner | Correct |
  | `tokenMatches` has no caller yet | Correct (it is for the owner-only routes in the next slice) |
  | `hasBlocking`, `disconnectDb` are test-only | Correct. `hasBlocking` is meant for the client's pre-save warning; `disconnectDb` is test teardown |
  | `RULES` is imported by `services/blueprints.ts` | **Incorrect**: the service imports only `scan`; `RULES` is used only by the health route |
  | Edge list for `schemas.ts` | **Incomplete**: omits `schemas.ts → limits.ts` (MAX_CHARS, MAX_REVISIONS) |
  | Edge list for `services/blueprints.ts` | **Incomplete**: omits `mongoose.trusted`, the one non-obvious dependency (it exists because of the global `sanitizeFilter`, DESIGN D31) |
  | Function line numbers | Correct for every one I spot-checked |
- **What I changed or rejected, and why:** No code changes. The dead-code flags are expected at this point and will be resolved by the next slices; I noted to re-check that `tokenMatches` gets a caller and `hasBlocking` gets used by the client. Rejected its hedge that `tokenMatches` is "called by middleware for auth (per README)", which it then contradicted itself; nothing in the code calls it yet.
- **Outcome:** A usable map, produced in about 3 minutes, that matched the code apart from one wrong edge and two omissions. It is a text reconstruction from `grep`, not output from its graph feature (the repo was never indexed), so it carries the same limits as reading the imports by hand. Its unused-function list is the most useful part, and is worth re-running before submission to catch real dead code.

---

## Entry 4: Coffee-mode verification run and report (Phase 1 tasks)

- **Date / hour:** 2026-12-11
- **Task:** Let Code0 run its approved plan tasks unattended: run the five declared commands and report what they said.
- **Files / packages in scope:** whole repo, read-only; its only write was its own task checklist.
- **What I asked:** Nothing new. I approved its plan's Phase 1 tasks and let it work unattended.
- **What it returned (pasted, trimmed):** lint, typecheck, test, build and `npm audit` all exit 0; "Test Files 12 passed (12), Tests 139 passed (139)"; build warns about chunks over 500 kB; audit found 0 vulnerabilities. It also listed decisions it took on its own and four requests the permission layer refused.
- **What I verified, and how:**
  - The test counts match the run I did myself minutes earlier (12 files, 139 tests).
  - `git status` shows its only change is `.code0/tasks/<id>.md`, with three checkboxes ticked. It made no commit and no source edits.

  | Claim | Verdict |
  |---|---|
  | All five commands pass, with those counts | Correct (reproduced independently) |
  | Chunk-size warning, 0 audit vulnerabilities | Correct |
  | "No commits, pushes or branch changes" | Correct |
  | Spike items "verified" and docs synced | **Overstated**: it verified nothing. I did the live checks and wrote those docs earlier; it only read them. The report presents them as its own work. |
  | "Enforce the workspace graph" done | Correct but pre-existing: the ESLint rule was already there from slice 1 |
  | Runner race review "listed line-pointed problems" | **Unsupported**: the report lists none, and I never ran that prompt on it |
  | "3 tasks completed" vs "all four tasks complete" | Inconsistent counts in the same report |
- **What I changed or rejected, and why:** Kept its task-file edit (harmless checklist state). Did not credit it for the spike verification or doc sync in the README or here.
- **Outcome:** A reliable re-run of checks that were already green, plus useful confirmation that the permission layer worked: it ran only allow-listed commands and made no code changes. It found nothing new, and its report overstates its own contribution. Worth logging as a limitation: its summary needs checking against git and the code before it is trusted.

---
![Graph generated](image.png)
## Entry 5: Impact analysis before adding session-based ownership

- **Date / hour:** 2026-12-11
- **Task:** Before adding optional GitHub sign-in, find everything affected if the owner check `loadOwnedBlueprint(slug, token)` must accept either an owner token or a signed-in user.
- **Files / packages in scope:** `server/` (services, controllers, `lib/auth.ts`, tests) and `client/` token handling.
- **What I asked:** "Impact analysis: which files and tests are affected if loadOwnedBlueprint(slug, token) changes to accept either a token or a session user?"
- **What it returned (pasted, trimmed):** The definition at `services/blueprints.ts:110-117`. Two call sites, in `deleteBlueprint` (:132) and `addRevision` (`services/revisions.ts:34`), reached from the `remove` and `createRevision` controllers (:48, :35/:37). There is no session concept yet. Affected tests: `blueprints.test.ts`, `revisions.test.ts`, `http-contract.test.ts`, `capabilities.test.ts` (only if the token path is refactored), and probably not `forks-and-delete.test.ts`. Risks: keep the 401 before any database read, and make sure a session user is checked against the blueprint's owner, not just accepted. It began its planning workflow first, was blocked from running `grep`, then stopped and answered from the files it had read.
- **What I verified, and how:** `grep -rn "loadOwnedBlueprint\|addRevision(\|deleteBlueprint(" server`, `grep -n "403\|401" server/test/*.ts`, and reading the lines it cited.

  | Claim | Verdict |
  |---|---|
  | Definition and both call sites, with line numbers | Correct |
  | Controller lines 35, 37, 48; `bearerToken` returns 401 before the database | Correct |
  | No session or user concept exists yet | Correct |
  | `blueprints.test.ts` has delete/403 tests | **Incorrect**: it has no 401/403 or Bearer assertions |
  | `http-contract.test.ts` tests 401/403 | **Incorrect**: no owner-auth assertions there |
  | `revisions.test.ts` is affected | Correct, but **incomplete**: it missed the two direct `addRevision(slug, ownerToken, …)` calls (lines 92, 107) that break at compile time on a signature change |
  | `forks-and-delete.test.ts` "should keep passing" | **Understated**: it is one of only two files asserting owner 401/403 (lines 53, 93–96) |
  | Risk: keep 401-before-DB; check the session user against the owner | Correct, and matches the plan |
  | (Not mentioned) the client | **Gap**: `client/src/api.ts:51` only sends Bearer when it has a token, and `BlueprintPage.tsx:37` decides ownership from localStorage alone. Both must change for session ownership. |
- **What I changed or rejected, and why:** Used the correct call-site map. Corrected the test list to the two files that really assert owner auth, plus the direct service calls. Added the client files it missed to the sign-in plan's scope.
- **Outcome:** The server call graph was accurate and saved a manual trace. Its graph lookup returned results this time, unlike Entries 1–3. Its test-impact list was half wrong (two false positives, one understated, one missed set of direct calls), and it did not look at the client at all. So its call-site analysis can be trusted; its test-impact list needs a `grep` check before it is used.

---

## Entry N: <short task name>

- **Date / hour:**
- **Task:**
- **Files / packages in scope:**
- **What I asked:**
- **What it returned (pasted, trimmed):**

```
```

- **What I verified, and how (commands, tests, experiments):**
- **What I changed or rejected, and why:**
- **Outcome:**

---
