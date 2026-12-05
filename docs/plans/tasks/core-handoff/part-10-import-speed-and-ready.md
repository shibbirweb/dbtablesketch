# Part 10: Import speed and ready

## Goal

A performance test shows the main thread never blocks for more than 50 ms while the core imports a 1 MB SQL file (CR-02.2), then every check on the branch is green and the pull request is described and marked ready.

## Read first

- `README.md`, and Handoff from part 9.
- `docs/plans/acceptance/07-platform.md` lines 15 to 24.
- `apps/web/tests/performance/canvas-speed.spec.ts` lines 1 to 60 (how speed tests measure).

## Known facts

- Speed tests live in `apps/web/tests/performance/` and run in CI's `performance` job (`bun run test:performance`), checked 2026-12-06.
- Import runs in the worker; the measured window is decided in the Code section (from choosing the file until the import log shows, and the apply step's core work).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Write `apps/web/tests/performance/import-speed.spec.ts` as the Code section says (a generated 1 MB SQL file, long tasks measured with a `PerformanceObserver`).
3. If it fails, move the blocking work as the Code section says, and push until it passes.
4. Wait for every check on the head commit (performance, the `sql` jobs and CodeQL too).
5. Write the pull request description: summary, the criteria now fully tested with their spec files, test plan as plain bullets; `gh pr ready <n>`.
6. Commit (`test:[#251] ...`) with Status and Handoff, push, wait for CI.

## Done when

- `import-speed.spec.ts` passes in CI's `performance` job; every check on the head commit passes; the pull request is ready.

## Review before ending

- Handoff lists, for the adviser, every criterion now covered with its test file, and the new required checks (`sql (...)`).
- Tick this part in README Status and rewrite README Handoff.
