# Part 3: Viewport and search (CR-03.9)

## Goal

The Rust core answers `viewport.set`, keeps the subscription and fills `changed.upserted` with the render data of changed objects in view (with stubs for off-screen relationship ends), and answers `search` with the TypeScript core's results in the same order on shared queries that a Rust test and a TypeScript test both run (CR-03.9). The viewport and search checks pass natively and join `passing-checks.txt`; the pull request has its description and is ready.

## Read first

- `README.md` (rules, D1 to D5 and later) and the Handoff (part 2: what to reuse, the `requireRect` and `zoom` checks still to port, `announce_change` with `upserted: []`, the viewing checks still skipped).
- `docs/plans/09-core-interface.md` lines 283 to 364 (`viewport.set`, the subscription, stubs, `search` with `match` and `limit`) and lines 210 to 240 (the lines `changed.upserted` brings back for layout and flow changes).
- `apps/web/src/lib/core/ts-core/requests/viewing-requests.ts`: `viewport.set`, `search` and `requireRect`; `core-state.ts`: the viewport kept on the state and how `changed.upserted` is built; `search.ts` (170 lines) and `search.test.ts` (the queries and documents its tests use).
- `packages/core-protocol/conformance/checks/viewing-checks.ts`: the checks requiring `viewport.set` or `search` (grep `"viewport.set"`, `"search"`).
- `crates/dbtablesketch-core/src/rendering/render_scope.rs`, `src/viewing/mod.rs`, `src/session/mod.rs` (`announce_change`, `CoreState`), part 1's shared fixture format (`packages/core-protocol/fixtures/issues/` and the D4 note in the README).
- `docs/plans/acceptance/07-platform.md`: CR-03.9.

## Known facts

- (2026-12-12, adviser) Search shared fixtures (D2, D4): put them in `packages/core-protocol/fixtures/search/`, a document and a list of `{ query, limit, match, expected }` cases taken from `search.test.ts`'s queries (and a few more for ranking and the `contains` mode if its tests have them). The TypeScript test reads the file and runs the TypeScript search; the Rust test does the same; both are named for CR-03.9. Write `expected` from the TypeScript output once and check it by eye against `search.test.ts`'s assertions.
- (2026-12-12, adviser) Part 2 of the editing plan's D10 noted `changed.upserted` is empty until `viewport.set`; the checks that compare `upserted` after a layout or flow change (line bend, route, flow, RL-09.2) become runnable now.
- (2026-12-12, adviser) Search compares names with Unicode case folding and the TypeScript core's ordering (diagram order, then ranking); the spike #307 port counted characters where TypeScript counts UTF-16 code units: on non-ASCII names those differ, so follow the TypeScript behavior and add a shared case with a non-ASCII name to prove it.

## Code

Files: `crates/dbtablesketch-core/src/viewing/` (`viewport.rs`, `search.rs`, or the names part 2 used), `src/session/mod.rs` (the viewport on `CoreState`, `upserted` in `announce_change`), `packages/core-protocol/fixtures/search/`, `crates/dbtablesketch-core/tests/search_fixtures.rs`, a TypeScript test next to `search.test.ts`, `crates/dbtablesketch-core-harness/passing-checks.txt`, this plan's README; `~/prefetch/dbtablesketch/rust-core-viewing/pr-body.md`.

1. `viewport.set` with `requireRect` and the `zoom` and `detail` checks, the subscription kept until the next `viewport.set`, `new`, `open` or `close` (as the TypeScript core), and `changed.upserted` for changed objects in the rectangle with stubs.
2. `search` with `match` (`fuzzy` default, `contains`) and `limit`, equal to the TypeScript results and order.
3. The shared search fixtures and the two CR-03.9 tests.
4. Capabilities `viewport.set`, `search`. Run the harness test; add newly passing checks to `passing-checks.txt` (sorted); none listed may fail. In Handoff, list the checks still skipped and the later CR-03 task each waits for.
5. Local checks as in the README rules, plus `cd apps/web && bunx --bun vitest run src/lib/core/ts-core/search` and `bun run check`.
6. After all 29 check runs on the head commit pass: `pr-body.md` (what the Rust core now does: validation with the issues event, render data and every viewing request, the viewport subscription, search; CR-03.4 and CR-03.9 with their shared fixtures; the count of passing conformance checks; a `Test plan` heading with plain bullets; no checkboxes; no closing keywords), then `gh pr edit 675 --body-file ~/prefetch/dbtablesketch/rust-core-viewing/pr-body.md` and `gh pr ready 675`.

## Steps

1. `git pull` on `feat/rust-core-viewing`.
2. Follow the Code section steps 1 to 5.
3. Commit (`feat:[#252] ...` for the core, `test:[#252] ...` for the shared fixtures and tests) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.
4. Code step 6.

## Done when

- When both CR-03.9 tests pass on the shared queries, the viewport and search checks pass natively in CI, `passing-checks.txt` has grown and lost nothing, every check on the head commit passes, and the pull request is ready.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/`, `Cargo.lock`, `packages/core-protocol/fixtures/`, the two TypeScript test files of parts 1 and 3, and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff (the count of passing checks, the skipped checks and the task each waits for).
