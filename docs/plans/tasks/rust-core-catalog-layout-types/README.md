# rust-core-catalog-layout-types The Rust core's catalog, auto layout and generated protocol types (#252, CR-03)

The sixth and last CR-03 task (#252, the Rust core crate). After the model (#663), editing (#670), viewing (#675), import (#681) and export (#686) tasks, every conformance check passes natively except the two that need `catalog.get` and `layout.auto`. This task adds `catalog.get`, `layout.auto` with the design preview's tidy layout, and generates the TypeScript protocol types in `packages/core-protocol` from Rust types with `ts-rs`. It covers CR-03.10 (auto layout within 1 pixel of the TypeScript core, 200 tables natively within the PF-03.1 budget), CR-03.13 (protocol types generated with `ts-rs`, committed, checked in CI) and, once no check is skipped, CR-03.3 (the conformance suite passes natively with no check skipped), in `docs/plans/acceptance/07-platform.md`.

The TypeScript core is the reference: `catalog.get` and `layout.auto` in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts`, `auto-layout.ts`, the preview's `apps/web/src/lib/features/canvas-ui/auto-layout.ts` (`tidyLayout`), `type-catalog/`; the protocol types in `packages/core-protocol/src/` (about 1,080 lines: `model.ts`, `operations.ts`, `requests.ts`, `events.ts`, `render.ts`, `catalog.ts`, `palette.ts`, `envelope.ts`).

The work is six parts (D10). Run each one in its own new session so the context stays small.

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
| Pull request | #693 (draft; part 6 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #252 (CR-03, the feature); part sub-issues #688 to #692 and #695 (label `part`) | 2026-12-13 |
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
| 4 | `part-04-typescript-types-operations.md` | opus | #691 | The 48 operation payloads as Rust types (`Operation` tagged by `op`), generated and swapped into `operations.ts` |
| 5 | `part-05-typescript-types-render-catalog-events.md` | opus | #692 | Render, catalog, event and envelope types generated and swapped into `render.ts`, `catalog.ts`, `events.ts` and `envelope.ts` |
| 6 | `part-06-typescript-types-requests.md` | opus | #695 | Request payloads and results as Rust types, generated and swapped into `requests.ts`; every protocol type generated (CR-03.13); the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 catalog.get (2026-12-13)
- [x] Part 2 layout.auto (CR-03.10, CR-03.3) (2026-12-13)
- [x] Part 3 ts-rs setup and model types (CR-03.13) (2026-12-13)
- [ ] Part 4 Operation types (in progress: proven `Exact` in c3b3c05, `operations.ts` re-exports the generated type; the Rust test next)
- [ ] Part 5 Render, catalog, event and envelope types
- [ ] Part 6 Request types, the pull request ready

## Decisions

- D1 (2026-12-13, adviser): the last CR-03 task holds catalog, auto layout and `ts-rs` in five parts: two requests first (they end the skipped checks), then the types in three slices by file. Reason: the 1,080 lines of protocol types need Rust types for request payloads and results the core now reads as JSON maps; a slice per session keeps each swap checkable.
- D2 (2026-12-13, adviser): generated files go to `packages/core-protocol/src/generated/` and the hand-written files re-export them, after a type test proves each pair `Exact`. Reason: the package's import paths stay the same for the app, and a mismatch shows as a compile error before anything is removed.
- D3 (2026-12-13, adviser): `ts-rs` behind an optional `typescript` feature. Reason: the WebAssembly modules (D11) must not carry it; the generation runs as a test with the feature on.
- D4 (2026-12-13, adviser): every part on Opus. Reason: layout parity within a pixel and exact type shapes are subtle.
- D5 (2026-12-13, part 1): `tests/catalog_fixtures.rs` compares the core's `catalog.get` answer with the file as parsed JSON, and checks the text byte for byte on `type_catalog(dialect)` (the `Serialize` struct) written as `JSON.stringify(catalog, null, 1)`. Reason: the core's answers are `serde_json::Value` maps without `preserve_order`, so their keys come out sorted; the struct keeps the TypeScript field order, which the `ts-rs` parts build on.
- D6 (2026-12-13, part 2): the auto layout fixtures compare operations from `auto_layout_operations` (public in `tools`) on the parsed document, and the files are checked byte for byte on the TypeScript side only; the 200-table case is generated with the seeded generator in the TypeScript test (not `tests/e2e/canvas-diagrams.ts`, which imports Playwright). Reason: the Rust side's numbers are compared as numbers (positions within 1 pixel, CR-03.10), and a Vitest file cannot import the Playwright helpers.
- D7 (2026-12-13, part 2): the CR-03.3 harness test now also fails when any check is skipped, and its title says so. Reason: CR-03.3 asks for no skipped check, and the core now reports every capability the suite needs.
- D8 (2026-12-13, part 3): the check is `scripts/ci/generated-protocol-types.ts` (its test names CR-03.13): it runs the `export_bindings` tests with `TS_RS_EXPORT_DIR` set to `target/generated-protocol-types/` and compares that folder with the committed one file by file, so a changed, new or left over file fails; `--write` empties and rewrites the committed folder. Reason: `git diff --exit-code` misses new files and `ts-rs` never deletes a file whose type is gone; a CR-03.13 test in Rust would be feature-gated and so never in the nextest JUnit report the acceptance check reads.
- D9 (2026-12-13, part 3): each type test (`Exact` per pair) is committed before the swap and removed in the swap commit, since afterwards it compares a type with itself; the model's proof is commit 7341b24 (`packages/core-protocol/src/generated-model.test.ts`). Generated types keep their Rust names; `model.ts` renames on re-export only where the names differ (`ColumnDefault as Default`) and re-exports only the names it already had (types such as `Identity` or `TableLayout` stay unexported, so `export *` in `index.ts` never meets a clash). Reason: no duplicated declarations to keep in step, and the package's names stay as they were.

- D10 (2026-12-13, adviser): the types are six parts, not five: operations alone (part 4), then render, catalog, events and envelope (part 5), then requests with the ready pull request (part 6, issue #695). Reason: the 48 operation payloads have no Rust types yet (the core reads them as JSON, TypeScript builds them with `Partial` and `Omit` over `OperationMap`), which is a session's work; requests are the largest file.
## Handoff

- Done: part 3. `ts-rs` `=12.0.1` (MIT; brings `ts-rs-macros`, `thiserror`, `termcolor`) is an optional dependency of `dbtablesketch-core`, enabled only by the `typescript` feature; `cargo tree` shows it only with the feature, the WebAssembly and `--no-default-features` builds pass without it, and `scripts/ci/exact-crate-pins.ts` now also requires it pinned exactly. Every model type (`src/model/*.rs`, 37 types) has `#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]`. Overrides: `Diagram.format` `ts(type = "\"dbtablesketch\"")` (a Rust `String`, the literal in TypeScript); `ts(optional)` on every `Option` field with `skip_serializing_if = "Option::is_none"` (`ColumnType` `values`, `IndexPart` `length`, `RelationshipLayout` `bend` and `route`), since `ts-rs` otherwise writes `field?: T | null`; `RelationshipLayout.flow_reversed` `ts(type = "true")` (serde's `default` plus `skip_serializing_if` already make it optional). Nothing else needed one: `BTreeMap<Id, V>` comes out as `{ [key in string]: V }` (no `?` for a string key), which is `Exact` with `Record<Id, V>`; no `u64` or `i64` in the model; untagged and `kind`-tagged enums come out as the same unions. Richer TypeScript doc comments moved into the Rust docs (`Layout.relationships`, `RelationshipRoute`, `IndexPart` `length`), and `ts-rs` copies them. `.cargo/config.toml` sets `TS_RS_EXPORT_DIR` to `packages/core-protocol/src/generated` (one `<RustName>.ts` per type, `import type { X } from "./X"` without an extension, a header comment), ignored by Prettier and ESLint. The `Exact` proof of every pair passed in 7341b24; `model.ts` now re-exports the generated types (keeping `Id`, `Color`, `NoteColor`, `WithDefaults` hand-written, `ColumnDefault as Default`). The generation command is `bun scripts/ci/generated-protocol-types.ts --write`; CI step "Protocol types match their Rust source (CR-03.13)" in the `rust` job (Ubuntu) runs clippy with `--features typescript` and the script without `--write`. `scripts/ci/changes.ts` starts the Rust job for `.cargo/` and the script too. Tests: `scripts/ci/generated-protocol-types.test.ts` (two CR-03.13 tests), a CR-03.13 test in `workflow-gates.test.ts`; `bun scripts/acceptance.ts`: CR-03 13 of 13 criteria have tests.
- What parts 4 and 5 repeat: derive with the same `cfg_attr` line on the Rust types (add them to the core first where it reads JSON maps), regenerate with `--write`, commit the generated files with a `<file>-types.test.ts`-style `Exact` test (`true satisfies Exact<Generated, HandWritten>` per pair, the pattern in 7341b24), then replace the hand-written declarations with `export type { X } from "./generated/X"` and remove the test in the swap commit (D9). Watch for name clashes between files under `export *` (re-export only names the file already had) and for `Option` fields that must be `?:` without `| null` (`ts(optional)`). Update the comment in `src/index.ts` ("so far the model") as files switch.
- CI on 25a8c36 (the part's code head): 26 of 29 checks pass, including `rust (ubuntu-latest)` with the new step. `performance` failed twice (run 49032544694 and its re-run): the two PF-01.5 tests at 2,000 tables, at 15% zoom (long tasks of 50 to 80 ms, up to 24.6% dropped frames). Not caused by this part: it changes only TypeScript types, which the build erases, and the same PF-01.5 tests failed on df15509 (the docs-only commit before this part, run 49031452780) and on `develop` (bfd3da0, run 49024928560). `passed` fails with it and `acceptance` was skipped. The adviser may want a re-run or an issue for the PF-01.5 margin at 2,000 tables.
- Left: parts 4 to 6.
- Decisions: D1 to D9.
- Files: `crates/dbtablesketch-core/Cargo.toml`, `Cargo.lock`, `crates/dbtablesketch-core/src/model/*.rs`, `.cargo/config.toml`, `packages/core-protocol/src/generated/` (37 files), `packages/core-protocol/src/model.ts`, `src/index.ts`, `scripts/ci/generated-protocol-types.ts` and its test, `scripts/ci/exact-crate-pins.ts`, `scripts/ci/changes.ts`, `scripts/ci/workflow-gates.test.ts`, `.github/workflows/ci.yml`, `.prettierignore`, `eslint.config.js`, `docs/plans/09-core-interface.md`, this README.
- Pull request: #693 (draft).
- Open questions: none.
