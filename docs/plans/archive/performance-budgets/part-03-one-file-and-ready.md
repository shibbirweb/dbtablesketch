# Part 3: One file and ready

## Goal

A test naming PF-03.2 that every performance test and the bundle script read their budgets from `performance-budgets.json`, its `$comment` up to date, every check green, the pull request ready.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `performance-budgets.json` and Handoff from part 2.
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) `performance-budgets.json` has `$comment`, `canvas`, `autoLayout`, `import` and `bundle`. Its readers: `apps/web/tests/performance/canvas-speed-pages.ts:19` (for `canvas-speed.spec.ts` and `canvas-low-zoom-speed.spec.ts`), `import-speed.spec.ts:16` to `:20`, `auto-layout-speed.spec.ts`, `scripts/bundle-size.ts` (its entry reads `bundle`); `apps/web/src/lib/features/canvas/canvas-geometry.ts:31` keeps the two low zoom numbers as constants, and `canvas-geometry.test.ts` checks they equal the file's `canvas` entry.
- (2026-12-11, adviser) Parts 1 and 2 measured on CI: import 826 ms (budget 1000), bundle first load 188895 B (210000) and total 523611 B (580000), gzip.
- (2026-12-11, adviser) `rust (macos-latest)` is often not picked up by a hosted runner ("not acquired by Runner of type hosted", capacity on macOS arm64); that cancels it and fails `passed`. It is not this task's failure: re-run it with `gh run rerun <run> --failed` once, then report it in Handoff if it stays cancelled.

## Code

Files: `scripts/performance-budgets.test.ts` (new), `performance-budgets.json` (`$comment` only, if needed).

1. `scripts/performance-budgets.test.ts` (bun test), tests named PF-03.2:
   - `PF-03.2 every budget lives in performance-budgets.json`: the file parses, has `canvas`, `autoLayout`, `import` and `bundle`, and every leaf budget is a positive number (walk the object; skip `$comment`).
   - `PF-03.2 every performance check reads its budgets from performance-budgets.json`: each of `apps/web/tests/performance/canvas-speed-pages.ts`, `import-speed.spec.ts`, `auto-layout-speed.spec.ts` and `scripts/bundle-size.ts` contains `performance-budgets.json`, and every `*.spec.ts` under `apps/web/tests/performance/` either contains it or imports a file in that folder that does (`canvas-speed.spec.ts` and `canvas-low-zoom-speed.spec.ts` read it through `canvas-speed-pages.ts`).
   - `PF-03.2 WASM size budgets wait for Phase 1b`: `$comment` says so (a sentence naming WASM sizes and Phase 1b), so the criterion's second half is checked against the file, not only written in the plan.
   Copy the style of `scripts/bundle-size.test.ts` (paths from `import.meta.dir`).

2. `$comment`: re-read it whole after parts 1 and 2; one sentence per budget group, no leftover "added here when they are checked" for anything already checked.

3. Local checks: `bun test scripts/performance-budgets.test.ts scripts/bundle-size.test.ts`, `bun run check`, `bun scripts/acceptance.ts` (PF-03.1 and PF-03.2 both have tests now).

4. Push, read `gh pr checks 557`, fix what this part broke. When every check passes (macOS rule above): tick Status, rewrite Handoff as the final summary for the fold (what each part did, the measured numbers, D1 to D3), commit, push, `gh pr ready 557`.

## Steps

1. `git pull` on `feat/performance-budgets`.
2. Follow the Code section.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`test:[#258] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push. Then `gh pr ready 557`.

## Done when

- PF-03.2 has a test and the pull request is ready.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
