# Part 3: No I/O and WebAssembly in CI (CR-03.11)

## Goal

The `rust (ubuntu-latest)` CI job fails when `dbtablesketch-core` depends on an I/O crate, builds the core for `wasm32-unknown-unknown`, and checks the Rust crates' licenses; the Rust job also runs when the file format's schema or fixtures change; the checks name CR-03.11; the pull request has its description and is ready.

## Read first

- `README.md` (rules, D1 to D8) and the Handoff (part 2: the core `include_str!`s `packages/file-format/schema/dbtablesketch.schema.json` and its tests read `packages/file-format/fixtures/`).
- `.github/workflows/ci.yml` lines 1 to 92 (the `changes` job and the `rust` job: steps run only `if: needs.changes.outputs.rust == 'true'`, some only on `ubuntu-latest`) and lines 95 to 120 (the `js` job: `oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6 # v2.2.0`, the `Dependency licenses` step).
- `scripts/ci/changes.ts` (the `rustPatterns`) and the tests that cover it (grep `rustPatterns\|rust:` in `scripts/ci/*.test.ts`).
- `scripts/ci/licenses.ts` (the allowed SPDX list and how exceptions work) and `scripts/ci/licenses.test.ts` (how it is tested).
- `rust-toolchain.toml`.

## Known facts

- (2026-12-12, adviser) Adding steps inside the existing `rust` job adds no new check name, so the required checks do not change (no `sync-required-checks.ts` run). Keep every new step inside `rust`, on `ubuntu-latest` only.
- (2026-12-12, adviser) The licenses script's comment says "Rust crates get cargo-deny once they have dependencies (Phase 1b)". Recommended instead of a new tool: reuse `allowedLicenses` for crates by reading `cargo metadata --format-version 1 --locked` (each package's `license` SPDX expression; `OR` means any one allowed part is enough, `AND` means every part), in a new `scripts/ci/crate-licenses.ts` that imports the list from `licenses.ts`, with a Bun test; record the choice (D9) and update that comment. The crates today: `serde`, `serde_derive`, `serde_json`, `itoa`, `memchr`, `ryu`, `proc-macro2`, `quote`, `syn`, `unicode-ident` (check with `cargo metadata`); all MIT or Apache-2.0.
- (2026-12-12, adviser) The I/O check: `cargo tree -p dbtablesketch-core -e normal --prefix none --locked` lists the core's normal dependencies (not dev). Fail on a list of I/O and runtime crates: `axum`, `sqlx`, `tokio`, `hyper`, `reqwest`, `mio`, `async-std`, `tower`, `rusqlite`, `postgres`, `std-fs` style crates you find reasonable; keep the list in one place and say in its comment why each is there. A Bun script `scripts/ci/core-has-no-io.ts` that runs the command and checks its output, with a Bun test on sample outputs, fits the repository's scripts (D18: scripts are TypeScript on Bun).
- (2026-12-12, adviser) The WebAssembly build: add `targets = ["wasm32-unknown-unknown"]` to `rust-toolchain.toml` (spike #307 recommended it, D10) and a step `cargo build -p dbtablesketch-core --target wasm32-unknown-unknown --locked` in the Ubuntu job. The other OS jobs also install the target through the toolchain file; that is a small download, accept it.
- (2026-12-12, adviser) `changes.ts`: the Rust job must also run when `packages/file-format/schema/` or `packages/file-format/fixtures/` change, since the core compiles the schema in and its tests read the fixtures; add the patterns and a test case.

## Code

Files: `rust-toolchain.toml`, `.github/workflows/ci.yml` (the `rust` job only), `scripts/ci/changes.ts` and its test, `scripts/ci/core-has-no-io.ts` and `scripts/ci/core-has-no-io.test.ts`, `scripts/ci/crate-licenses.ts` and `scripts/ci/crate-licenses.test.ts`, `scripts/ci/licenses.ts` (only its comment, and an export if the list is not exported), this plan's README; `~/prefetch/dbtablesketch/rust-core-model/pr-body.md`.

1. `core-has-no-io.ts`: exported `ioCrateNames`, `ioCratesIn(cargoTreeOutput: string): string[]`, and a main that runs the command with `Bun.spawnSync`, prints what it found and exits 1 on a match. Tests: `test("CR-03.11 the core's dependency list with no I/O crate passes", ...)`, `test("CR-03.11 a dependency on tokio or axum fails", ...)`, one with a crate whose name only contains an I/O name (for example `tokio-util-like` must be judged by exact crate name, not a substring; decide and test it).
2. `crate-licenses.ts`: exported `crateLicenseProblems(metadata)`, main reads `cargo metadata --format-version 1 --locked`; skips the workspace's own crates (AGPL-3.0-only); tests with a sample metadata JSON: an allowed crate, an `OR` expression with one allowed part, a disallowed license, a missing license.
3. `ci.yml`, in the `rust` job, after the toolchain install and only on `ubuntu-latest` with Rust changes: `oven-sh/setup-bun` (same pin as the `js` job), then steps named `Core has no I/O crates (CR-03.11)` running `bun scripts/ci/core-has-no-io.ts`, `Core builds for WebAssembly (CR-03.11)` running the build, and `Crate licenses` running `bun scripts/ci/crate-licenses.ts`. Keep the workflow tests green (`scripts/ci/workflow-gates.test.ts` and any test reading `ci.yml`).
4. Show once that the I/O check fails: on a throwaway local branch or uncommitted change, add `tokio = "1"` to the core's `Cargo.toml`, run `bun scripts/ci/core-has-no-io.ts` and see it exit 1, then remove it and run `cargo clean`; write the output line in Handoff. Do not push that change.
5. Local checks: `bun test scripts/ci`, `bun run check`, `bun scripts/ci/no-em-dash.ts`, `cargo build -p dbtablesketch-core --target wasm32-unknown-unknown --locked` (after `rustup target add` through the toolchain file), `cargo test --locked`, then `cargo clean`.
6. After all 29 check runs on the head commit pass, and the Ubuntu Rust job's log shows the three new steps ran: `pr-body.md` (what the Rust core now has: the model, reading and writing the file format with upgrades, newer files read-only, invalid files refused, and the CI checks; the criteria with tests: CR-03.1, CR-03.2, CR-03.11; a `Test plan` heading with plain bullets; no checkboxes; no closing keywords), then `gh pr edit 663 --body-file ~/prefetch/dbtablesketch/rust-core-model/pr-body.md` and `gh pr ready 663`.

## Steps

1. `git pull` on `feat/rust-core-model`.
2. Follow the Code section steps 1 to 5.
3. Commit (`ci:[#252] ...` for the workflow and scripts, `feat:[#252] ...` only if crate code changes) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.
4. Code step 6.

## Done when

- When the CR-03.11 checks run in CI and pass, a deliberate bad dependency was shown to fail them (on a throwaway commit or locally), every check on the head commit passes and the pull request is ready.

## Review before ending

- `git diff origin/develop --stat` lists only `crates/dbtablesketch-core/`, `Cargo.lock`, `rust-toolchain.toml`, `.github/workflows/ci.yml`, `scripts/ci/` and this plan folder.
- `cargo clean` ran after the last cargo command.

- Tick this part in README Status and rewrite README Handoff.
