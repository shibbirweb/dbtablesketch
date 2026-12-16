# Part 1: file format version 6

## Goal

Format version 6 in both cores: `settings.autosave_seconds: null` means autosave is off (DM-03.5); the 5 to 6 upgrade step turns an older file's `null` (which no app could set) into 20 and keeps an integer; every writer writes version 6 and every fixture that holds the current version moves to it.

## Read first

1. This plan's README (Rules, Decision D3).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-03.5; `docs/plans/06-data-model.md`, the `autosave_seconds` row (line 74) and the file format section on upgrade steps.
3. `packages/file-format/src/{format.ts, upgrade.ts, upgrade-steps/index.ts, upgrade-steps/from-4-to-5.ts}`, `packages/file-format/fixtures/README.md`, `packages/file-format/src/file-format.test.ts` (how the fixtures are read; `grep -n` for `upgrade` and `newer`).
4. `crates/dbtablesketch-core/src/file_format/{mod.rs, upgrade.rs, upgrade_steps/mod.rs, upgrade_steps/from_4_to_5.rs}` and the core's file format tests (`grep -rn "blog-version\|fixtures/upgrade" crates/dbtablesketch-core/tests`).
5. `packages/file-format/schema/dbtablesketch.schema.json` lines 80 to 110 (`autosave_seconds` today: an integer of 1 or more, or `null`).

## Known facts

1. Checked 2026-12-16 on `f35767a0`: the current version is 5 on both sides (`currentFormatVersion` in `format.ts`, `CURRENT_FORMAT_VERSION` in `mod.rs`); the steps are `from-1-to-2` to `from-4-to-5` (TypeScript) and `FromVersion1To2` to `FromVersion4To5` (Rust, `SHIPPED_UPGRADE_STEPS`). `autosave_seconds` is already in the model (`Option<f64>` in Rust, `number | null` in the generated types) and in the schema; what changes is its meaning in version 6 and the step.
2. `fixtures/newer/` holds `blog-version-6` and `tables-as-map-version-6` as files from a newer version: once 6 is current they must become version 7 (rename them and their `format_version`; the tests that name them follow), so they still come from a newer version.
3. `fixtures/upgrade/` gains `blog-version-5.dbts.json` (today's `valid/blog.dbts.json` at version 5) that upgrades to `valid/blog.dbts.json`; add an upgrade fixture or a unit case where version 5 has `autosave_seconds: null` and version 6 has 20, and one with 60 that stays 60, on both cores. `valid/` files are the writer's exact output and move to version 6 (Prettier skips that folder).
4. About 40 files hold `"format_version": 5` (`grep -rln '"format_version": *5' . | grep -v node_modules`): the core-protocol fixtures (auto-layout, issues, search), `file-format/fixtures/{valid,invalid}`, two app e2e fixtures, two design parity fixtures, two app sources, the server's test fixture and `core-protocol/conformance/documents.ts`. A document a reader upgrades can stay at 5 where the test is about reading old files; a document compared with the writer's output must be 6. Change each on purpose, not with one blind replace, and keep `06-data-model.md`'s example in step.
5. The two cores must agree: the conformance suite runs the same fixtures on the TypeScript and Rust cores (`packages/core-protocol/conformance/`, the Rust harness in `ci.yml`'s Linux `rust` job), and `bun scripts/ci/generated-protocol-types.ts` checks the generated types.

## Code

Files: `packages/file-format/src/{format.ts, upgrade-steps/index.ts}`, new `packages/file-format/src/upgrade-steps/from-5-to-6.ts`, `packages/file-format/schema/dbtablesketch.schema.json` (the version and `autosave_seconds`' description), `packages/file-format/fixtures/` (fact 2 and 3; `README.md` names the new files), `packages/file-format/src/file-format.test.ts`, `crates/dbtablesketch-core/src/file_format/{mod.rs, upgrade_steps/mod.rs}`, new `crates/dbtablesketch-core/src/file_format/upgrade_steps/from_5_to_6.rs`, the core's tests that name the fixtures, the files of fact 4, `docs/plans/06-data-model.md` (only the `autosave_seconds` row's "From the next format_version" becomes "From format version 6"), this plan's README.

1. `fromVersion5To6` (TypeScript) and `FromVersion5To6` (Rust): summary "autosave_seconds null means autosave off; an older null becomes 20"; `upgrade` sets `settings.autosave_seconds` to 20 when it is `null` (or missing), keeps a number.
2. Both current versions to 6; the step lists; the schema.
3. Fixtures and tests (facts 2 to 4); test names carry `DM-03.5` (`test("DM-03.5 ...")`, `// AC: DM-03.5` above the Rust test).

## Steps

1. `git pull` on `feat/server-saving`.
2. Follow the Code section; `bunx --bun vitest run` in `packages/file-format` and `packages/core-protocol`, the app's Vitest for the files fact 4 changed, `bun run check`, `cargo test -p dbtablesketch-core --locked`, `bun test crates/dbtablesketch-core-harness/tests/` if it can run locally (else CI), `bun scripts/ci/generated-protocol-types.ts`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the DM-03.5 tests pass in CI on both cores and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
