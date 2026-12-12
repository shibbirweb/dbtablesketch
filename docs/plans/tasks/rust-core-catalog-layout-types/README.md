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
- [ ] Part 2 layout.auto (CR-03.10, CR-03.3)
- [ ] Part 3 ts-rs setup and model types (CR-03.13)
- [ ] Part 4 Operations, render, catalog and palette types
- [ ] Part 5 Request, event and envelope types

## Decisions

- D1 (2026-12-13, adviser): the last CR-03 task holds catalog, auto layout and `ts-rs` in five parts: two requests first (they end the skipped checks), then the types in three slices by file. Reason: the 1,080 lines of protocol types need Rust types for request payloads and results the core now reads as JSON maps; a slice per session keeps each swap checkable.
- D2 (2026-12-13, adviser): generated files go to `packages/core-protocol/src/generated/` and the hand-written files re-export them, after a type test proves each pair `Exact`. Reason: the package's import paths stay the same for the app, and a mismatch shows as a compile error before anything is removed.
- D3 (2026-12-13, adviser): `ts-rs` behind an optional `typescript` feature. Reason: the WebAssembly modules (D11) must not carry it; the generation runs as a test with the feature on.
- D4 (2026-12-13, adviser): every part on Opus. Reason: layout parity within a pixel and exact type shapes are subtle.
- D5 (2026-12-13, part 1): `tests/catalog_fixtures.rs` compares the core's `catalog.get` answer with the file as parsed JSON, and checks the text byte for byte on `type_catalog(dialect)` (the `Serialize` struct) written as `JSON.stringify(catalog, null, 1)`. Reason: the core's answers are `serde_json::Value` maps without `preserve_order`, so their keys come out sorted; the struct keeps the TypeScript field order, which the `ts-rs` parts build on.

## Handoff

- Done: part 1. `catalog.get` in `crates/dbtablesketch-core/src/tools/catalog_get.rs`, first in `TOOL_REQUESTS` (`catalog.get`, `clipboard.copy`; part 2 adds `layout.auto` between them, the TypeScript order). The dialect error lists `Dialect::ALL` (new, `model/diagram.rs`) by its serde names. `type_catalog/mod.rs` now holds `DialectCatalog { dialect, types, functions }` entries, `catalog_functions(dialect)` and `type_catalog(dialect) -> TypeCatalog` (`Serialize`, TypeScript field order); `MYSQL_FUNCTIONS` and `POSTGRESQL_FUNCTIONS` sit at the end of the dialect files; `CatalogType`, `TypeParam`, `TypeFamily`, `TypeAttribute` derive `Serialize` (`is_listed` written only when false). Shared fixtures in `packages/core-protocol/fixtures/catalog/` (five dialects, README, in `.prettierignore`), written and checked by `apps/web/src/lib/core/ts-core/type-catalog/catalog-fixtures.test.ts` (`WRITE_CATALOG_FIXTURES=1`) and checked by `crates/dbtablesketch-core/tests/catalog_fixtures.rs` (D5). Unit tests in `src/tools/tests.rs`: the invalid dialect error, MariaDB equal to MySQL, the type JSON shape, SQL Server and SQLite empty. `passing-checks.txt` 114 to 115 lines; of the 116 conformance checks only the `layout.auto` one is left skipped.
- Found: Known fact 4 was off: the `unknown_type` catalog check already passed natively and was listed, so only the `catalog.get` check was added.
- Left: parts 2 to 5.
- Decisions: D1 to D5.
- Files: the ones above and this README.
- Pull request: #693 (draft).
- Open questions: none.
