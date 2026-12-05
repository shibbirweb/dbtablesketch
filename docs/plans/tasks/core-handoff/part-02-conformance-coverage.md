# Part 2: Conformance coverage

## Goal

The conformance suite covers every Phase 1 request, operation and error code (CR-05.1): a new check for `layout.auto`, and a coverage test that fails when a Phase 1 request, operation or error code has no check. The suite runs against the TypeScript core in its Web Worker with nothing skipped (CR-05.2). No app changes.

## Read first

- `README.md` (D7).
- `docs/plans/acceptance/07-platform.md` lines 25 to 31 (CR-05).
- `packages/core-protocol/conformance/checks/conformance-check.ts`, `conformance/harness.ts` lines 80 to 110.
- `packages/core-protocol/conformance/checks/editing-checks.ts` (one check to copy, named in Code).
- `apps/web/src/lib/core/core-worker.test.ts` lines 1 to 30.

## Known facts

- On `a22ed92` (2026-12-06) `conformanceCoverage()` misses requests `layout.auto`, `diff`, `dbml.get`, `dbml.edit` and error `internal`; every one of the 48 operations is covered (29 requests, 10 error codes in total).
- `layout.auto` is implemented in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts:25`; the TypeScript core refuses scope `{ ids }` with `unsupported` (`09-core-interface.md:467`).
- `core-worker.test.ts:17` runs every conformance check in a real worker (title `CR-02.1 ...`).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add the `layout.auto` check as the Code section says (moves tables, one undo step restores every position, `{ ids }` refused with `unsupported`, refused while read-only if the read-only checks cover requests).
3. Add the coverage test named in Code with the exceptions from D7, and the CR-05.2 test in the worker test file.
4. Run `cd packages/core-protocol && bunx --bun vitest run`, `cd apps/web && bunx --bun vitest run src/lib/core`, and `bun run check`.
5. Commit (`test:[#254] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The coverage test passes and fails if one Phase 1 request is removed from every check's `covers` (try it once locally, then undo).
- The CR-05.2 test passes in a real worker with no check skipped; CI on the head commit passes.

## Review before ending

- Re-run the coverage script from Code and confirm only D7's exceptions are missing.
- Tick this part in README Status and rewrite README Handoff.
