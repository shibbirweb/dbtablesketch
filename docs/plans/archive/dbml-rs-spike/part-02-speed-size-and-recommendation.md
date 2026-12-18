# Part 2: speed, size and the recommendation

## Goal

`findings.md` has the Speed and size section (parse time for DBML of 500 and 2,000 tables, the WASM size `dbml-rs` adds), the License and upkeep section, and the Recommendation section for D15: use `dbml-rs`, use it with named workarounds, or write our own lossless parser, with the parser's shape (crates such as `rowan` and `logos` with their licenses, verify), where it lives (`core.wasm` or `import.wasm`, D11), and the work it means for code mode.

## Read first

- `README.md` (rules, D1, D2) and the Handoff (part 1's counts and lossless answer).
- `spikes/dbml-rs/findings.md` (part 1's sections).
- `docs/plans/04-decisions.md` D11 (grep `import.wasm`, `The DBML parser lives where code mode`) and D15 (lines 474 to 488).
- `docs/plans/archive/wasm-bundle-size/README.md` Handoff and its findings file (how the size spike built and measured the WASM: profile, gzip).
- `crates/dbtablesketch-core/src/dbml/write_dbml.rs` lines 1 to 40 (our writer, which can generate large DBML from a generated diagram for the timing).

## Known facts

- (2026-12-19, adviser) Budgets to compare with: PF-03's 1 MB SQL import under the budget in `performance-budgets.json` (`import.milliseconds`), CR-04.10's WASM size budgets, and code mode's live sync after a short pause (CM-03): a full re-parse of a 2,000-table DBML must fit well inside that pause, or the parser must be incremental.

## Code

Files: `spikes/dbml-rs/src/main.rs` (or a second binary), `spikes/dbml-rs/results/speed-and-size.md`, `spikes/dbml-rs/findings.md`, this README.

1. Generate DBML for 500 and 2,000 tables (about 10 columns each, relationships, a few groups and notes): write it from a small generator in the spike (or with our DBML writer's shape), save to `~/prefetch/dbtablesketch/dbml-rs-spike/`, and time `dbml-rs` parsing each, median of 10 runs, release build.
2. WASM size: build a `cdylib` for `wasm32-unknown-unknown` with the size settings D11 uses, once with `dbml-rs` called and once without, and compare raw and gzip sizes.
3. License and upkeep: the crate's license, last release date, open issues, how many maintainers, its dependencies and their licenses.
4. Recommendation: from both parts, choose, with reasons, what is missing and what each choice costs; if our own parser, sketch its layers (lexer, lossless tree, typed AST over it, model mapping, text edits for canvas changes) and name the crates with licenses. Say where it lives and how it keeps CR-04.10's size budget.
5. `cargo clean` in `spikes/dbml-rs/` after the last cargo command.

## Steps

1. `git pull` on `spike/dbml-rs-spike`.
2. Follow the Code section.
3. Commit with this README's Status and Handoff, push.

## Done when

- When `findings.md` has all five sections with measured numbers and one recommendation for D15, and the branch is pushed.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/dbml-rs/` and this plan folder; `cargo clean` ran.
- Tick this part in README Status and rewrite README Handoff (the recommendation in one line, "CI not checked").
