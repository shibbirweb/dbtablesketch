# Part 9: Worker crash recovery

## Goal

When the core's worker crashes, the real editor starts a new worker, reopens the diagram from its recovery draft (or its saved copy when there is no draft), fails every pending request, and a toast says the work is restored and the undo history was lost (CR-02.4).

## Read first

- `README.md`.
- `docs/plans/acceptance/07-platform.md` lines 15 to 24 (CR-02).
- `apps/web/src/lib/core/worker-transport.ts`, `core-client.ts` lines 80 to 129, `start-core-worker.ts`.
- `apps/web/src/lib/state/core-session.svelte.ts` lines 40 to 140.
- `apps/web/src/lib/storage/recovery-drafts.ts`.

## Known facts

- `workerTransport` reports worker failures through `onFailure(listener)`, which nothing uses yet (`worker-transport.ts:8` to `:40`); `CoreClient.failPending(code, message)` exists (`core-client.ts:85`), checked 2026-12-06.
- The real editor makes its session with `new CoreSession(startCoreWorker())` (`diagram-editor.svelte:98`); `startCoreWorker` returns only the client (`start-core-worker.ts:6` to `:12`).
- Recovery drafts are written about 1 s after the last change with `serialize` `mark_saved: false` and read with `RecoveryDrafts.read(diagramId)` (`recovery-drafts.ts:42`; PG-08.3).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Surface worker failures from `startCoreWorker` and restart in `CoreSession` as the Code section says.
3. Reopen from the recovery draft and show the toast (text in `en.ts`).
4. Unit tests with a fake transport that fails (pending requests rejected, the session reopened from the draft); an e2e test `apps/web/tests/e2e/core-crash-recovery.spec.ts` that makes the worker fail through the test hook from Code and checks the diagram and the toast.
5. `bun run check`; CHANGELOG line.
6. Commit (`feat:[#251] ...`) with Status and Handoff, push, wait for CI.

## Done when

- The CR-02.4 unit and e2e tests pass in CI; every other check passes.

## Review before ending

- A second crash right after the first restarts again and never loops.
- Tick this part in README Status and rewrite README Handoff.
