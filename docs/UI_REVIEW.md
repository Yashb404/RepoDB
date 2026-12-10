# UI review: slice A (editor, run, presets)

Two passes over the production build (`vite build && vite preview`), driven with Playwright Chromium:

1. **Designer pass**: every visual decision, judged by one goal: a visitor gets to a real result and wants to come back.
2. **First-time user pass**: clicking through as someone who has never seen the app, noting where they get confused or would leave. This is a scripted walkthrough, not a study with real users.

Evidence is from screenshots taken at 1440×900, 1280×720 and 390×844, plus measurements listed with each item. Items are tagged **[D]** (designer) or **[U]** (first-time user).

**How to use this file:** fix items in order. Each item names the files involved and an acceptance check. Prefer adding the check as an E2E test in `client/e2e/` where one is given. Do not build anything listed under "Out of scope".

---

## Critical

### C1 [U] On a phone, Run sits about 3,000 px below the top of the page
- **Seen:** at 390×844 the visitor scrolls past the header, the title block, three stacked preset cards, Schema and Seed before reaching Run. The only action that produces value is the hardest thing to find.
- **Fix:**
  - Below the `lg` breakpoint, pin the run bar to the bottom of the viewport (a `fixed bottom-0` bar that reuses `RunBar`).
  - Pad the page bottom so the bar doesn't cover the footer.
  - Make the preset cards a single horizontally scrolling row on small screens.
- **Files:** `client/src/App.tsx`, `client/src/components/RunBar.tsx`, `client/src/components/PresetStrip.tsx`
- **Accept:** a test in the E2E "on a phone" block asserts, right after load, `expect(runButton(page)).toBeInViewport()`.

### C2 [U][D] The engine status says "starting Postgres…" right after every successful run
- **Seen:** screenshots taken after a run (JSONB result, Stopped) show `● starting Postgres…` in the title block. That's the next spare worker booting, but it reads as "it crashed and restarted" at the moment the user should feel success.
- **Fix:**
  - Once any worker has reported a version, keep showing `● Postgres 19.0`.
  - Show "starting" only before the first ready.
  - Tracking the spare can be a quiet suffix (`· next run ready`) or nothing.
- **Files:** `client/src/runner/engine.ts` (status model), `client/src/components/Header.tsx`
- **Accept:** E2E: after a successful run, the title block contains `Postgres 19` and does not contain `starting`.

### C3 [D] The result appears dimmed: the payoff is animated away
- **Seen:** the result blocks use the page-load `.reveal` animation (0.55 s plus up to 6×70 ms). Screenshots taken right after the table appeared show rows at roughly 30% opacity, on both desktop and mobile. Query time was 1.6 ms, yet the UI made it look slow.
- **Fix:** drop `.reveal` from `ResultBlock`, or replace it with a 120 ms opacity-only fade and no per-statement stagger.
- **Files:** `client/src/components/ResultsPanel.tsx`, `client/src/index.css`
- **Accept:** a screenshot taken 150 ms after the table becomes visible shows full-contrast text.

### C4 [U] Clicking a preset silently replaces the user's SQL, with no undo
- **Seen:** a user edits the query, clicks another example card "just to look", and their work is gone. The editors' own undo history doesn't help, because the whole document was replaced.
- **Fix:** if the current input differs from the last loaded preset, keep a snapshot. Show an inline notice "Replaced your SQL with *Window-function ranking* · Undo" that restores the snapshot. Use a snapshot plus undo rather than a confirm dialog: a dialog interrupts browsing, and undo doesn't.
- **Files:** `client/src/App.tsx`, plus a small new `Notice` component
- **Accept:** E2E: edit the query, click another preset, click Undo; the query pane holds the edited text again.

---

## High impact

### H1 [U] An error names a line but doesn't show it
- **Seen:** "SEED, LINE 2 FAILED · SQLSTATE 42601". The user has to find line 2 in the Seed pane themselves.
- **Fix:**
  - Add an `errorLine?: number` prop to `SqlEditor`.
  - Apply a CodeMirror line decoration (a fault-coloured left border and tint) to that line, and scroll it into view.
  - Clear it on the next edit or run.
  - Make "Seed, line 2" in the error report a button that focuses that editor on that line.
- **Files:** `client/src/components/SqlEditor.tsx`, `client/src/components/ResultsPanel.tsx`, `client/src/App.tsx`
- **Accept:** E2E: after a seed error on line 2, the Seed editor has exactly one `.cm-error-line`.

### H2 [U] A refresh loses everything
- **Seen:** no draft persistence. One accidental reload after ten minutes of editing, and the visitor leaves.
- **Fix:**
  - Save `{schemaSql, seedSql, querySql, presetId}` to `localStorage` (debounced by about 300 ms) and restore it on load.
  - Add a small "Reset to example" action.
  - This stays local, so the title block's "Uploaded: nothing" remains true.
- **Files:** `client/src/App.tsx`, plus a new `client/src/draft.ts` with a unit test for parsing a corrupt or old stored value
- **Accept:** E2E: edit, reload, and the edit is still there.

### H3 [D] Result tables stretch two columns across the whole panel
- **Seen:** in the JSONB result, `name` sits at x≈634 and `color` at x≈1128, with nothing between. The eye can't connect a row's values.
- **Fix:**
  - Let the table size to its content (`w-auto`, `min-w-[50%]`) with comfortable column padding.
  - Right-align numeric columns: add `types: number[]` (from `fields[].dataTypeID`) to `ResultSet` in `runner/core.ts`, and treat int2/int4/int8/numeric/float4/float8 (21, 23, 20, 1700, 700, 701) as numeric.
- **Files:** `client/src/runner/types.ts`, `client/src/runner/core.ts`, `client/src/components/ResultsPanel.tsx`, `client/test/golden.test.ts` (assert `types`)
- **Accept:** in the golden test, the window-ranking `salary` column type is 23. Numeric cells render with `text-right`.

### H4 [D] Faint text fails WCAG AA contrast
- **Measured:** `--color-chalk-faint` (#6683a5) is **4.20:1** on the sheet background (#06203a), below the 4.5:1 that AA requires for small text. It's used for 10.5–11 px text: sheet asides, footer, run status and timings.
- **Fix:** raise `--color-chalk-faint` to a value of at least 4.5:1 on #06203a (about #7f9bbd; re-measure), and set a minimum size of 11 px for that text.
- **Files:** `client/src/index.css`
- **Accept:** the contrast ratio is at least 4.5:1, computed with the WCAG relative-luminance formula. Add the numbers to the PR description.

### H5 [D] Everything is a label, so nothing stands out
- **Seen:** sheet titles, preset titles, statement captions, the Run button and the title block all use the same 10.5 px uppercase, widely tracked Martian Mono. The page has texture but no hierarchy.
- **Fix:**
  - Keep the uppercase tracked style only for sheet numbers and titles and for the title block.
  - Preset titles go to Instrument Serif at about 20 px.
  - Statement captions become sentence case at 12 px ("Statement 2 · CREATE · ok").
  - Run keeps its uppercase.
- **Files:** `client/src/components/PresetStrip.tsx`, `client/src/components/ResultsPanel.tsx`
- **Accept:** a visual check against the 1440×900 screenshot shows three distinct text levels: display, label and body.

### H6 [D] The EXPLAIN preset's punchline is buried and cut off
- **Seen:** the point of the preset is "Seq Scan, 5.8 ms → Bitmap Index Scan, 0.0 ms". It renders as two long `pre` blocks whose first lines are cut at the right edge ("…(actual time=0.100..5.800 rows=10.00 loo").
- **Fix:**
  - Wrap plan lines (`whitespace-pre-wrap break-words`).
  - Colour scan node names (`Seq Scan`, `Index Scan`, `Index Only Scan`, `Bitmap Heap Scan`, `Bitmap Index Scan`) in the accent colour.
  - Make the `Execution Time:` line bold.
  - This is text only. Plan parsing or visualisation is out of scope for the project.
- **Files:** `client/src/components/ResultsPanel.tsx` (the `Plan` component). Render highlighted parts as React elements; never inject HTML.
- **Accept:** E2E: the index-vs-seq preset shows a highlighted `Seq Scan` element and a highlighted `Bitmap Index Scan` or `Index Scan` element.

### H7 [U] The first visit waits about 7 s with no explanation
- **Measured:**
  - Throttled to 9 Mbit/s down with 60 ms RTT, the first boot took **6.8 s** and downloaded **10.7 MB** (PGlite `.wasm` is 9.5 MB raw / 3.4 MB gzipped, `.data` is 6.3 MB).
  - A cached reload took **1.5 s**.
  - `vite preview` serves the hashed assets with `Cache-Control: no-cache`.
- **Fix:**
  - (a) While booting, the title block says "downloading Postgres (~10 MB, first visit only)".
  - (b) Add a `vercel.json` header rule so `/assets/(.*)` gets `Cache-Control: public, max-age=31536000, immutable`. File names are content-hashed, so this is safe.
  - (c) Check whether Vercel compresses the `.data` file. If it doesn't, record that in Known limitations.
- **Files:** `client/src/components/Header.tsx`, `vercel.json`
- **Accept:** on the deployed site, `curl -sI https://repodb-tau.vercel.app/assets/<pglite wasm file>` shows the immutable header.

### H8 [U] On desktop the first click isn't obvious
- **Seen:** the eye lands on the Schema sheet at top left. Run is visible (y≈570 at 1440×900) but small, at the bottom of the right column. With an example already loaded, one click on Run is the whole path to value, and nothing says so.
- **Fix (recommended):** auto-run the *default preset* once, the first time the engine reports ready. This is safe: it's the app's own SQL, not a shared link. The project's never-auto-run rule applies to untrusted local-only links. Keep the idle copy for when the user has edited before the first ready.
- **Alternative:** a large secondary Run button inside the idle Result panel.
- **Files:** `client/src/App.tsx`
- **Accept:** E2E: a fresh load shows a result table without any click.

### H9 [U] On a phone the Run button wraps to two lines and shows a keyboard shortcut
- **Seen:** "▶ RUN" and "CTRL ↵" stack into a tall button. There is no Ctrl key on a phone.
- **Fix:** hide the `kbd` hint on coarse pointers (`[@media(pointer:coarse)]:hidden`), and keep the button on one line (`whitespace-nowrap`).
- **Files:** `client/src/components/RunBar.tsx`, `client/src/components/ResultsPanel.tsx` (idle copy)

---

## Nice to have

- **N1 [D] Shorten the page-load stagger.** At 250 ms after navigation the editors are still invisible (1440×900 and 1280×720 screenshots), and the full reveal takes about 0.9 s. Use 40 ms steps and a 0.35 s duration.
- **N2 [U] The "loaded" marker stays after the user edits.** It claims the example is still loaded when it isn't. Show "loaded · edited" when the input differs from the preset (the same check as C4).
- **N3 [D] Show the boot time once in the title block** ("booted in 1.7 s"). It quietly proves that real Postgres is in the tab.
- **N4 [U] Long seed lines are cut with no cue.** Add a right-edge fade on the editor scroller, or a per-pane line-wrap toggle.
- **N5 [D] Nested scrolling in Result.** On desktop it scrolls inside the panel (`max-h-[70vh]`) as well as with the page. Let it grow with the page above the `lg` breakpoint.
- **N6 [U] Esc should stop a running query**, matching the Stop button.
- **N7 [D] No favicon.** Because of the SPA fallback, `/favicon.ico` is answered with `index.html`. Add a small SVG favicon (an orange "DB" on ink) and link it in `index.html`.
- **N8 [U] Screen readers hear "A-1 JSONB filtering load →".** Mark the sheet code and arrow `aria-hidden`, and give the button the name "Load example: JSONB filtering".
- **N9 [D] Statement captions show only the command** ("CREATE" for `CREATE INDEX`). Postgres doesn't return the statement text, and splitting SQL client-side is fragile, so skip this unless a cheap, correct approach turns up.

---

## Out of scope for this pass (already planned; do not build from this file)
- Save, share link, owner token, open `/b/:slug`, fork, delete, revisions. These are slice B.
- Once Save exists, the title block row "Uploaded: nothing" must change to something true, such as "nothing until you Save".
- Mongo-backed rate limiter (server).

## Already fixed during this review
- **Panes overflowed their grid column.** Long CodeMirror lines widened the Schema and Seed sheets under the Query and Result sheets. On a 390 px phone they covered the Run button, which could not be clicked.
  - **Cause:** a grid item's default `min-width: auto`.
  - **Fix:** `min-w-0` on the left column and on `Sheet`.
  - **Guard:** the E2E test "on a phone › long SQL lines do not push panes over the Run button". Verified that it fails when the fix is reverted.
