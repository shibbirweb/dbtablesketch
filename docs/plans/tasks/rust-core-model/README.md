# rust-core-model The Rust core's model and file format (#252, CR-03)

The first build task of milestone 0.2.0 (Phase 1b). CR-03 (the Rust core crate, #252) is split into tasks; this one gives `crates/dbtablesketch-core` the diagram model and the file format, so every later task (operations, validation, import, export, search, layout) has typed documents to work on. It covers CR-03.1 (read and write every valid fixture, round trip equal as JSON values), CR-03.2 (upgrade steps from version 0 on equal to the TypeScript upgrade; newer files read-only) and CR-03.11 (no I/O: a CI check on the crate's dependencies, and a build for `wasm32-unknown-unknown`), in `docs/plans/acceptance/07-platform.md`.

The TypeScript side is the reference: `packages/core-protocol/src/model.ts` (the types), `packages/file-format/` (read, write, upgrade steps, the JSON Schema, the fixtures). Spike #307 already ported `model.ts` to Rust with serde (`spikes/wasm-bundle-size/core-module/src/model.rs` on the unmerged branch `origin/spike/wasm-bundle-size`; its round trip of `every-field.dbts.json` and `blog.dbts.json` passed), so part 1 starts from that file rather than from nothing.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-model part N from docs/plans/tasks/rust-core-model/README.md.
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
| Worktree | `worktrees/rust-core-model` (the only feature worktree) | 2026-12-12 |
| Branch | `feat/rust-core-model` from `origin/develop` at `29540ae`; each part pulls it first | 2026-12-12 |
| Commits | `<type>:[#252] summary` (`feat:` for crate code, `ci:` for the workflow, `docs:` for the plan) | 2026-12-12 |
| Pull request | #663 (draft; part 3 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #252 (CR-03, the feature); part sub-issues #660, #661, #662 (label `part`) | 2026-12-12 |
| Criteria | CR-03.1, CR-03.2, CR-03.11 in `docs/plans/acceptance/07-platform.md` (tests name them with `// AC: CR-03.n`; the adviser ticks them at the fold) | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-model`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; RL-09.2 and PF-01.5 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` is the domain (AGENTS.md, Architecture; D17): pure logic, no I/O, never `axum`, `sqlx`, `tokio` or file system access in library code. Tests may read fixture files from disk. New dependencies only where they earn their place (serde and serde_json are expected), with AGPL-compatible licenses; workspace lints stay on (`missing_docs` warns, clippy `-D warnings` in CI).
- The TypeScript packages are the reference and do not change in this task (`packages/core-protocol`, `packages/file-format`, `apps/web`); if the Rust side finds a TypeScript bug, record it in Decisions and Handoff for the adviser instead of fixing it here.
- Rust: `cargo fmt`, `cargo clippy --all-targets -- -D warnings`, `cargo test` locally, then `cargo clean` after the last cargo command (AGENTS.md). No CHANGELOG line: nothing a user sees changes in this task.
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/rust-core-model/`.

## Shared result files

None beyond the crate. Handoff names the modules and public types each part added, so the next part can build on them.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-model-and-round-trip.md` | opus | #660 | The model types in `dbtablesketch-core` (from spike #307's port), reading and writing the file format; a test naming CR-03.1 round trips every valid fixture |
| 2 | `part-02-upgrades-and-newer-files.md` | opus | #661 | The upgrade steps from version 0 on, newer files read-only, invalid files refused with the TypeScript reader's problem codes; tests naming CR-03.2 |
| 3 | `part-03-no-io-and-wasm-in-ci.md` | sonnet | #662 | CI fails when the core depends on an I/O crate, builds it for `wasm32-unknown-unknown`, and checks crate licenses; a test or check naming CR-03.11; the pull request ready |

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 Model and round trip (CR-03.1), 2026-12-12: every valid fixture round trips byte for byte.
- [x] Part 2 Upgrades, newer and invalid files (CR-03.2), 2026-12-12: every upgrade, newer and invalid fixture gives the TypeScript outcome.
- [ ] Part 3 No I/O and WebAssembly in CI (CR-03.11)

## Decisions

- D1 (2026-12-12, adviser): CR-03 is built as several tasks, this one first (model and file format), then operations with the conformance suite natively, validation, SQL import, exports, search and layout, and CR-03.13 (`ts-rs`) where the types settle. Reason: every later task needs the typed document, and one task per area keeps each plan to three or four parts.
- D2 (2026-12-12, adviser): part 1 starts from spike #307's `model.rs` (copied from `origin/spike/wasm-bundle-size`, with a note of its source in the commit message, not in the code). Reason: it already round trips two fixtures against the TypeScript core; rewriting it would cost a session for nothing.
- D3 (2026-12-12, adviser): parts 1 and 2 on Opus, part 3 on Sonnet. Reason: the model's serde shapes and upgrade parity are subtle; part 3 is CI steps with exact commands.
- D4 (2026-12-12, part 1): numbers stay `f64` as in `model.ts` (only `format_version` and `array_dims` are `u32`), and `write_document` writes them through its own `serde_json` formatter the way `JSON.stringify` does (`40`, not `40.0`; `1e+21`, `1e-7`). Reason: the fixtures hold whole numbers, `serde_json` writes an `f64` with a fraction, and the valid fixtures must come back byte for byte. Fields are declared in the schema's key order, which gives the TypeScript writer's key order.
- D5 (2026-12-12, part 1): nullable fields the schema requires (`alias`, `schema_id`, `color` and the like) use `deserialize_with = "Option::deserialize"`, so a missing key is refused rather than read as `null`; every object has `deny_unknown_fields`. `flow_reversed` is a `bool` left out when false (the file only ever holds `true`). `Default` from the spike is `ColumnDefault` and `TypeParam` is `TypeParameter`, so nothing shadows `std::default::Default`; the spike's unused `Dialect::name` and `ColumnType::array_dims` helpers were left out.
- D6 (2026-12-12, part 1): `read_current_document` refuses any integer version other than 5 with `invalid_version` and the message "The diagram uses file format version N; this app reads only version 5 so far." This is the placeholder part 2 replaces with upgrades (`missing_upgrade`) and newer files (read-only, `unreadable_newer_version`). The other messages are the TypeScript reader's own.
- D7 (2026-12-12, part 2): the constraints serde cannot see are checked by a small interpreter of the shipped JSON Schema (`file_format/schema_validation.rs`, the schema compiled in with `include_str!`) for exactly the keywords it uses, instead of one hand-written function per constraint. Its one `pattern` (hex colors) and one `format` (`date-time`, ported from `ajv-formats` 3) are hand-written in `string_formats.rs`, so no regular expression engine or JSON Schema crate is added. Reason: the hand-written list would have covered about 40 pointers and the lenient read for newer files needs the schema walked anyway; the interpreter gives the TypeScript reader's outcome by construction, details in Ajv's wording (`/layout: must have required property 'relationships'`), and the guard test (`the_checker_covers_every_keyword_the_schema_uses`) fails on any keyword, pattern or format it does not check, or an object that lists properties without `additionalProperties: false`. About 430 lines with comments, tests apart. A throwaway differential run of 4876 mutated `every-field` documents (every field deleted, nulled, emptied, retyped, given an extra key, as version 5 and 6) gave the TypeScript outcome in every case.
- D8 (2026-12-12, part 2): a newer file passes the lenient schema (as `schema.ts`: no `additionalProperties: false`, any `format_version`), then keeps only the fields the schema lists (`known_parts`; under `anyOf`/`oneOf` the first choice the value follows decides) and becomes the strict model. Its diagram keeps the file's own `format_version` (6 for `blog-version-6`), `is_read_only` is true, and nothing in the core writes it back; callers never offer to save it. A newer version above `u32::MAX` is refused as `unreadable_newer_version`. Whole numbers written with a fraction (`1.0`) are integers to the schema, as in JavaScript, so the reader turns them into integers before serde (`array_dims: 1.0` reads; `0.5` is refused). The trait method is `UpgradeStep::source_version` (clippy refuses `from_*` methods that take `self`); two steps for one version panic in `upgrade_document`, as the TypeScript one throws. `read_current_document` is gone (replaced by `read_document`).

## Handoff

- Done: parts 1 and 2. Part 2 split `file_format.rs` into the folder `crates/dbtablesketch-core/src/file_format/`: `mod.rs` (`FORMAT_NAME`, `CURRENT_FORMAT_VERSION`, `FileProblem`, `FileProblemCode`, re-exports), `read.rs` (`read_document(content: &[u8]) -> Result<ReadDocument, FileProblem>`, `read_document_with_upgrade_steps(content, &[&dyn UpgradeStep])`, `ReadDocument { diagram, is_read_only, upgraded_from: Option<u32>, warnings }`; the steps of `readDiagramFile`, every message word for word), `write.rs` (`write_document`, unchanged from part 1), `upgrade.rs` (trait `UpgradeStep: Sync { source_version, summary, upgrade(Value) -> Value }`, `upgrade_document(&Value, target_version, steps) -> Result<Value, MissingUpgradeStep { from_version }>`, `upgrade_step_problems`), `upgrade_steps/` (`FromVersion1To2` to `FromVersion4To5`, one file each naming its TypeScript file, and the registry `SHIPPED_UPGRADE_STEPS`), `schema_validation.rs` (strict and lenient schema problems, `known_parts`, the guard test; D7) and `string_formats.rs` (hex color, `date-time`). Tests: `tests/file_format_upgrades.rs` (8, every upgrade fixture with a synthetic version 0 step written equal to `valid/blog.dbts.json` byte for byte, order, missing step, broken result, input unchanged, the chain, duplicates), `tests/file_format_invalid_and_newer.rs` (8, every invalid fixture with the TypeScript code and message, details for each invalid document fixture, both newer fixtures, bytes and byte order marks, whole numbers with a fraction), helpers in `tests/common/mod.rs`; the round trip test now uses `read_document`. All name `// AC: CR-03.2` (the invalid fixture test also CR-03.1). `cargo fmt`, `cargo clippy --all-targets --locked -- -D warnings` and `cargo test --locked` (23 tests in the crate) pass locally; `cargo clean` ran.
- Left: part 3 (no I/O and WebAssembly in CI). For it: the core now has `include_str!` of `packages/file-format/schema/dbtablesketch.schema.json` (a compile-time read, so a build of the core needs that file next to it, also in a Docker build stage), and `std::sync::OnceLock` for the parsed schema, which builds for `wasm32-unknown-unknown`. Dependencies are still only `serde` and `serde_json`.
- Decisions: D7, D8.
- Files: `crates/dbtablesketch-core/src/file_format/**`, `crates/dbtablesketch-core/tests/{common/mod.rs,file_format_upgrades.rs,file_format_invalid_and_newer.rs,file_format_round_trip.rs}`.
- Pull request: #663 (draft).
- Open questions: none. A note for a later task: `writeDiagramFile` in TypeScript refuses a diagram that breaks the schema, while `write_document` writes any diagram; the operations task may want `schema_problems` before writing.
