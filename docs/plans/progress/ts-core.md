# Temporary TypeScript core and conformance suite (CR-02 #251, CR-05 #254)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/ts-core` |
| **Branch** | `feat/ts-core` |
| **Owned folders** | `apps/web/src/lib/core/`, the conformance tests in `packages/core-protocol/`, `docs/plans/09-core-interface.md`; small edits to `eslint.config.js` (CR-02.3 rule) and `apps/web/package.json` |
| **Pull request** | #341 (apps/web test setup) merged; #343 (first core pull request) open, CI running |
| **Status** | in review (#343) |

## Next up

1. #343 (worker, CoreClient, session, apply, undo and redo for diagram, table, column, relationship and layout operations, JSON open and serialize, read-only refusals, the CR-05 suite, the CR-02.3 rule): wait for CI and the adviser.
2. Then: viewport and index, search, validation, clipboard, the remaining operations, import and export, crash recovery (CR-02.4), the 50 ms main-thread check (CR-02.2).

## Update log

- 2026-11-30: feat:[#251] temporary TypeScript core in a Web Worker with CoreClient, session requests, apply, undo and redo for the first operations, read-only refusals; CR-05 conformance suite with capability-based skipping, per-operation undo and redo checks; CR-02.3 import rule. Work in progress, no pull request yet.
- 2026-11-30: docs:[#251] 09-core-interface.md records what building the core settled: capability names, session details (revision 0 on open, serialize clears dirty, no_document, open error codes, meta stamping, transferred bytes), apply rules (events before the response, empty ops, op_index, defaults), where the TypeScript core lives and how the conformance suite skips and counts coverage.
- 2026-11-30: chore:[#251] #341 (Vitest and workspace packages in apps/web) merged by the adviser with every check green; merged `develop` into `feat/ts-core`.
- 2026-11-30: docs:[#251] opened #343 into `develop`.
- 2026-11-30: chore:[#251] merged `develop` again for #342 (the acceptance job now runs the apps/web Vitest suite), so the CR-02 tests count in CI.
