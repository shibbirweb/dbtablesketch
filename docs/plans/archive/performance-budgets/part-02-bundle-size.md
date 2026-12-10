# Part 2: Bundle size

## Goal

A script that measures the built app's JavaScript (the start page's first load and the total, gzip), its budgets in `performance-budgets.json`, a CI step that fails over budget, and tests naming PF-03.1.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `performance-budgets.json` and Handoff from part 1.
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The app builds with `@sveltejs/adapter-static` (`apps/web/vite.config.ts:35`, `fallback: "index.html"`) into `apps/web/build/`; its JavaScript is under `build/_app/immutable/` (entry, nodes, chunks), and `build/index.html` names the start page's first-load scripts (`<script type="module">` and `<link rel="modulepreload">`). Check this on a local build (`cd apps/web && bunx --bun vite build`) before relying on it.
- (2026-12-11, adviser) The default build includes the design preview behind a dynamic import (`__HAS_DESIGN_PREVIEW__`, `scripts/design-preview-flag.ts`), so its code is in the total but not in the first load; Pages ships the default build until 1.0.0.
- (2026-12-11, adviser) The `js` job in `ci.yml` runs on every JavaScript change: `bun run check`, `bun run test` (which also builds the app four ways in `scripts/design-preview-flag.test.ts`, leaving a default build last), and the license check. Do not rely on that test's leftover build: build explicitly in the new step.
- (2026-12-11, adviser) Part 1 measured the import at 826 ms against 1000 ms on CI; `performance-budgets.json` is the one budgets file (PF-03.2).

## Code

Files: `scripts/bundle-size.ts` and `scripts/bundle-size.test.ts` (new), `performance-budgets.json`, `.github/workflows/ci.yml` (`js` job).

1. `scripts/bundle-size.ts` (the style of the other scripts: a pure function plus an `import.meta.main` entry):
   - `bundleSizes(buildFolder): { firstLoadGzipBytes, totalGzipBytes, firstLoadFiles }`: first load is every JavaScript file `index.html` loads or preloads, followed through their static imports only if `index.html` does not already list them (check whether SvelteKit's modulepreload list is complete; if it is, use it as it is); total is every `.js` file under `_app/immutable/`. Sizes are gzip (`Bun.gzipSync`, level 9) of each file, summed.
   - `bundleProblems(sizes, budget): string[]`: one line per budget exceeded, with the measured and budget bytes.
   - Entry: reads `performance-budgets.json`'s `bundle` entry, measures `apps/web/build`, prints both sizes and the first-load files, exits 1 on a problem.

2. `performance-budgets.json`: `"bundle": { "firstLoadGzipBytes": ..., "totalGzipBytes": ... }`. Measure a default build locally first, then set each budget to the measured size plus about 10%, rounded up to the next 10 kB; write the measured numbers in Handoff and the rule ("measured plus about 10%") in `$comment`, replacing "Bundle size budgets (PF-03.1) ... are added here when they are checked" with the real sentence.

3. `scripts/bundle-size.test.ts` (bun test), tests named `PF-03.1 ...`: on a small fake build folder written into a temp folder (an `index.html` with one module script and one modulepreload, three `.js` files under `_app/immutable/`), `bundleSizes` counts the first load and the total as expected; `bundleProblems` reports a budget exceeded and nothing within budget.

4. `ci.yml`, `js` job, after "Script tests":

   ```yaml
   - if: needs.changes.outputs.js == 'true'
     name: Bundle size against its budget (PF-03.1)
     run: |
       (cd apps/web && bunx --bun vite build)
       bun scripts/bundle-size.ts
   ```

   A step, not a job (no `sync-required-checks.ts`); no job-level `if`.

5. Push; read the `js` job log for the printed sizes on CI (they may differ slightly from the laptop) and record them in Handoff. These are the first bundle budgets, so if CI's sizes differ from the laptop's, set the budgets from CI's numbers by the same rule (measured plus about 10%) and say so in Handoff. Later changes never raise them (README rules).

Local checks: `bun test scripts/bundle-size.test.ts scripts/ci/workflow-gates.test.ts`, `bun run check`, and `bun scripts/bundle-size.ts` after a local build.

## Steps

1. `git pull` on `feat/performance-budgets`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`ci:[#258] ...` or `test:[#258] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The bundle budgets are checked in CI with tests naming PF-03.1.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
