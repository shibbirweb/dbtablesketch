# Temporary TypeScript core and conformance suite (CR-02 #251, CR-05 #254)

**Last updated:** 2026-11-30

| | |
| --- | --- |
| **Worktree** | `worktrees/ts-core` |
| **Branch** | `feat/ts-core` (this commit: `chore/web-test-setup`) |
| **Owned folders** | `apps/web/src/lib/core/`, the conformance tests in `packages/core-protocol/`, `docs/plans/09-core-interface.md`; small edits to `eslint.config.js` (CR-02.3 rule) and `apps/web/package.json` |
| **Pull request** | apps/web test setup (`chore/web-test-setup`), opened at the adviser's request so the storage worktree can build on it |
| **Status** | in progress |

## Next up

1. Once the test setup pull request merges, merge `develop` into `feat/ts-core`.
2. Open the first core pull request: worker, CoreClient, session, apply, undo and redo for the first operations, JSON open and serialize, read-only refusals, the CR-05 suite skeleton and the CR-02.3 lint rule.

## Update log

- 2026-11-30: chore:[#251] Vitest in apps/web (`vitest.config.ts`, `test` script that runs `svelte-kit sync` first, since the app's tsconfig extends the generated `$app/tsconfig`), the workspace packages `@dbtablesketch/core-protocol` and `@dbtablesketch/file-format`, and one test that reaches them.
