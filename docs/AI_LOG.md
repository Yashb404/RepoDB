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
- **Outcome:** _(write in your own words)_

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
