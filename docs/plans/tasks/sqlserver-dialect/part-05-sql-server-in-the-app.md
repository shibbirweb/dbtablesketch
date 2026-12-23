# Part 5: SQL Server in the app

## Goal

SQL Server is offered wherever a database is chosen, with its column templates (DB-15.1, DB-15.3). The last part: it marks the pull request ready.

## Read first

1. This plan's README and part 4's Handoff.
2. DB-15 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`).
3. `docs/plans/archive/sqlite-dialect/part-05-sqlite-in-the-app.md`.
4. The files the Code section names.

## Known facts

- The first load has about 3,000 bytes left.
- The design preview keeps its two databases (`archive/sqlite-dialect/`, D3).

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/sqlserver-dialect`; `bun install` if `bun.lock` changed.
2. Follow the Code section, TypeScript first, then Rust.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- The end-to-end tests pass in CI and the pull request is ready.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; the other four dialects give what they gave, but for what this part names.
- Tick this part in README Status and rewrite README Handoff.
