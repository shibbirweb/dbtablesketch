# rust-core-catalog-layout-types The Rust core's catalog, auto layout and generated protocol types (#252, CR-03)

The sixth and last CR-03 task (#252, the Rust core crate). After the model (#663), editing (#670), viewing (#675), import (#681) and export (#686) tasks, every conformance check passes natively except the two that need `catalog.get` and `layout.auto`. This task adds `catalog.get`, `layout.auto` with the design preview's tidy layout, and generates the TypeScript protocol types in `packages/core-protocol` from Rust types with `ts-rs`. It covers CR-03.10 (auto layout within 1 pixel of the TypeScript core, 200 tables natively within the PF-03.1 budget), CR-03.13 (protocol types generated with `ts-rs`, committed, checked in CI) and, once no check is skipped, CR-03.3 (the conformance suite passes natively with no check skipped), in `docs/plans/acceptance/07-platform.md`.

The TypeScript core is the reference: `catalog.get` and `layout.auto` in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts`, `auto-layout.ts`, the preview's `apps/web/src/lib/features/canvas-ui/auto-layout.ts` (`tidyLayout`), `type-catalog/`; the protocol types in `packages/core-protocol/src/` (about 1,080 lines: `model.ts`, `operations.ts`, `requests.ts`, `events.ts`, `render.ts`, `catalog.ts`, `palette.ts`, `envelope.ts`).

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-catalog-layout-types part N from docs/plans/tasks/rust-core-catalog-layout-types/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/rust-core-catalog-layout-types` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/rust-core-catalog-layout-types` from `origin/develop` at `ae9a9ab`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#252] summary` (`feat:` for crate code, `test:` for tests and fixtures, `ci:` for the workflow, `refactor:` for the protocol package switching to generated types, `docs:` for the plan) | 2026-12-13 |
| Pull request | #693 (draft; part 5 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #252 (CR-03, the feature); part sub-issues #688 to #692 (label `part`) | 2026-12-13 |
| Criteria | CR-03.3, CR-03.10, CR-03.13 in `docs/plans/acceptance/07-platform.md` (tests name them; the adviser ticks them at the fold) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-catalog-layout-types`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; PF-01.5, PF-03.1, RL-09.2 and PG-11.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11 is checked in CI). `ts-rs` sits behind an optional cargo feature (`typescript`), off by default, so neither WebAssembly module carries it.
- The TypeScript core is the reference for behavior; never change its behavior. Parts 3 to 5 change `packages/core-protocol`'s type files only by replacing hand-written types with generated ones of exactly the same shape (checked with `Exact` before the swap).
- `crates/dbtablesketch-core-harness/passing-checks.txt` only grows.
- Rust tests name their criterion with `// AC: <ID>` on the line above `#[test]` (never inside the function body: `scripts/acceptance.ts` reads the next `fn` line). TypeScript tests name it in the test title.
- Rust: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked` locally, build the harness with the `conformance` profile and run its Bun test (its README says how), then `cargo clean` after the last cargo command. Never run Playwright locally. No CHANGELOG line: nothing a user sees changes.
- Never read a file through a path with a glob or `..` outside the worktree. Never add a deliberately bad dependency to a real `Cargo.toml`.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/rust-core-catalog-layout-types/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt`: grows part by part.
- `packages/core-protocol/src/generated/`: the generated TypeScript, added part by part.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-catalog-get.md` | opus | #688 | `catalog.get` (types with aliases, params, families and attributes, default functions); the catalog checks pass natively |
| 2 | `part-02-auto-layout.md` | opus | #689 | `layout.auto` with the tidy layout as one undo step, within 1 pixel of TypeScript on shared fixtures and within the PF-03.1 budget natively (CR-03.10); no conformance check skipped (CR-03.3) |
| 3 | `part-03-typescript-types-setup-and-model.md` | opus | #690 | `ts-rs` behind the `typescript` feature, the model types generated into `packages/core-protocol/src/generated/`, checked `Exact` against `model.ts`, then `model.ts` re-exporting them; the CI check that a fresh generation matches (CR-03.13) |
| 4 | `part-04-typescript-types-operations-and-render.md` | opus | #691 | Operations, render, catalog and palette types generated and swapped the same way |
| 5 | `part-05-typescript-types-requests-and-events.md` | opus | #692 | Request payloads and results, events and the envelope as Rust types, generated and swapped; the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 catalog.get (2026-12-13)
- [x] Part 2 layout.auto (CR-03.10, CR-03.3) (2026-12-13)
- [ ] Part 3 ts-rs setup and model types (CR-03.13): in progress, the derives, generated model types and their `Exact` proof committed; `model.ts` swap and the CI step next
- [ ] Part 4 Operations, render, catalog and palette types
- [ ] Part 5 Request, event and envelope types

## Decisions

- D1 (2026-12-13, adviser): the last CR-03 task holds catalog, auto layout and `ts-rs` in five parts: two requests first (they end the skipped checks), then the types in three slices by file. Reason: the 1,080 lines of protocol types need Rust types for request payloads and results the core now reads as JSON maps; a slice per session keeps each swap checkable.
- D2 (2026-12-13, adviser): generated files go to `packages/core-protocol/src/generated/` and the hand-written files re-export them, after a type test proves each pair `Exact`. Reason: the package's import paths stay the same for the app, and a mismatch shows as a compile error before anything is removed.
- D3 (2026-12-13, adviser): `ts-rs` behind an optional `typescript` feature. Reason: the WebAssembly modules (D11) must not carry it; the generation runs as a test with the feature on.
- D4 (2026-12-13, adviser): every part on Opus. Reason: layout parity within a pixel and exact type shapes are subtle.
- D5 (2026-12-13, part 1): `tests/catalog_fixtures.rs` compares the core's `catalog.get` answer with the file as parsed JSON, and checks the text byte for byte on `type_catalog(dialect)` (the `Serialize` struct) written as `JSON.stringify(catalog, null, 1)`. Reason: the core's answers are `serde_json::Value` maps without `preserve_order`, so their keys come out sorted; the struct keeps the TypeScript field order, which the `ts-rs` parts build on.
- D6 (2026-12-13, part 2): the auto layout fixtures compare operations from `auto_layout_operations` (public in `tools`) on the parsed document, and the files are checked byte for byte on the TypeScript side only; the 200-table case is generated with the seeded generator in the TypeScript test (not `tests/e2e/canvas-diagrams.ts`, which imports Playwright). Reason: the Rust side's numbers are compared as numbers (positions within 1 pixel, CR-03.10), and a Vitest file cannot import the Playwright helpers.
- D7 (2026-12-13, part 2): the CR-03.3 harness test now also fails when any check is skipped, and its title says so. Reason: CR-03.3 asks for no skipped check, and the core now reports every capability the suite needs.

## Handoff

- Done: part 2. `layout.auto` in `crates/dbtablesketch-core/src/tools/layout_auto.rs` (registered in `TOOL_REQUESTS` between `catalog.get` and `clipboard.copy`; refusals and messages as the TypeScript core, `apply_as_one_step` only when there are operations). `tools/auto_layout.rs`: `auto_layout_operations(document, view, snap_step) -> Vec<Value>`, public as `dbtablesketch_core::tools::auto_layout_operations`. `tools/tidy_layout.rs` (public module): `tidy_layout(&LayoutInput) -> LayoutResult`, ported function by function (`columns_by_reference`, `ordered_columns`, `place_columns`, `add_link`), insertion order kept with index lists, plus `javascript_round` (exact `Math.round`, zero as `+0`). Shared cases in `packages/core-protocol/fixtures/auto-layout/` (11 files, `{ document, view: { show_comments }, snap_step, operations }`, README, in `.prettierignore`), written and checked by `apps/web/src/lib/core/ts-core/auto-layout-fixtures.test.ts` (`WRITE_AUTO_LAYOUT_FIXTURES=1`, a seeded generator for the generated cases) and checked by `crates/dbtablesketch-core/tests/auto_layout_fixtures.rs` (two `// AC: CR-03.10` tests: every case's operations, positions within 1 pixel, also sent through `layout.auto`; the 200-table case timed against `autoLayout` in `performance-budgets.json`). Every case matches exactly (difference 0). Timing on the laptop in a debug build: 141 ms for 200 tables (budget 500 ms), of which the layout itself is about 3.5 ms and the rest the existing apply and commit path. Unit tests in `src/tools/tests.rs`: each refusal, the empty diagram, one named undo step, `javascript_round`. `passing-checks.txt` 115 to 116 lines: all 116 conformance checks pass natively, none skipped; the harness test (CR-03.3) now fails on a skipped check (D7). `bun scripts/acceptance.ts`: CR-03 12 of 13 criteria have tests (CR-03.13 left for part 3).
- Left: parts 3 to 5.
- Decisions: D1 to D7.
- Files: the ones above, `crates/dbtablesketch-core-harness/tests/native-rust-core.test.ts`, `src/tools/mod.rs` and this README.
- Pull request: #693 (draft).
- Open questions: none.
