# dbml-rs-spike Spike: dbml-rs for lossless DBML editing (#308)

The first spike of milestone 0.3.0 (Phase 2). D15 in `docs/plans/04-decisions.md` and `docs/plans/05-code-mode.md` plan a DBML parser in the Rust core that builds a lossless syntax tree (comments, whitespace and formatting kept), so canvas edits become minimal text edits, and say "evaluate the `dbml-rs` crate first". This spike checks `dbml-rs` against every Phase 2 DBML construct, checks whether its tree keeps what lossless sync needs, measures its parse time and WASM size, and ends with a recommendation for D15: use `dbml-rs`, use it with named workarounds, or write our own lossless parser (with `dbml-rs` and `@dbml/core` as references).

The spike code lives on the spike branch only and is never merged, as the earlier spikes did (`archive/sqlparser-coverage/`). The adviser takes the findings into `develop` with a `docs/*` pull request (D15 in `04-decisions.md`, `05-code-mode.md`, PROGRESS) and archives this plan folder there. Part 8 of `phase-2-criteria` (#850) writes the code mode criteria from it.

The work is two parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue dbml-rs-spike part N from docs/plans/tasks/dbml-rs-spike/README.md.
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
| Worktree | `worktrees/dbml-rs-spike` (beside `worktrees/phase-2-criteria`, which changes only docs) | 2026-12-19 |
| Branch | `spike/dbml-rs-spike` from `origin/develop` at `6227e650`; never merged (D1); each part pulls it first | 2026-12-19 |
| Commits | `chore:[#308] summary` for spike code, `docs:[#308] summary` for the plan and findings | 2026-12-19 |
| Pull request | none: the branch is never merged (D1); the adviser's `docs/*` pull request carries the findings | 2026-12-19 |
| CI | none: no pull request, and the spike crate is outside the Cargo workspace. Each part runs the spike locally (`cargo run --release`, then `cargo clean`) and writes "CI not checked" in Handoff | 2026-12-19 |
| Issues | #308 (the spike, SPIKE-04, milestone 0.3.0); part sub-issues #853 and #854 (label `part`) | 2026-12-19 |
| Criteria | none (a spike); it decides D15's parser recommendation in `docs/plans/04-decisions.md` | 2026-12-19 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session, except what the CI row changes: there is no pull request and no CI, so no CHANGELOG line, and nothing in `apps/`, `website/`, `crates/` or `packages/` changes.
- Commit only to `spike/dbml-rs-spike`, push only to it, after every commit. Never merge, never rewrite history, never open a pull request.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Spike code goes only in `spikes/dbml-rs/`, a standalone Cargo package with its own empty `[workspace]` table, so the repository's workspace, `cargo test` and CI never build it. After the last cargo command of the part run `cargo clean` in that folder.
- A dependency must have an AGPL-compatible license; write each one's license in `findings.md`.
- Fixtures the spike writes go in `spikes/dbml-rs/fixtures/`, one small `.dbml` file per construct, named after it. Test cases taken from `@dbml/core` (Apache-2.0) keep a note of their source file.
- Human-readable names (AGENTS.md, Naming), never name other diagram products, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/dbml-rs-spike/`.

## Shared result files

- `spikes/dbml-rs/findings.md`: sections Coverage, Lossless tree, Speed and size, License and upkeep, Recommendation. Each part writes its sections.
- `spikes/dbml-rs/results/`: raw outputs (coverage table, timings, sizes).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-coverage-and-tree.md` | opus | #853 | The spike crate parses one fixture per Phase 2 DBML construct with `dbml-rs`; the Coverage and Lossless tree sections of `findings.md` |
| 2 | `part-02-speed-size-and-recommendation.md` | opus | #854 | Parse time on 500 and 2,000 table DBML, the WASM size it adds, license and upkeep, and a recommendation for D15 with the parser's shape and where it lives |

## Status

- [x] Plan drafted 2026-12-19.
- [x] Part 1 Coverage and the tree (2026-12-19)
- [x] Part 2 Speed, size and the recommendation (2026-12-19)

## Decisions

- D1 (2026-12-19, adviser): the spike branch is never merged; only the findings reach `develop` through the adviser's docs pull request. Reason: as the earlier spikes, spike code is throwaway and must not enter the workspace or CI.
- D2 (2026-12-19, adviser): the spike runs beside `phase-2-criteria`, whose part 8 (code mode) waits for it. Reason: the two change no common file, and the code mode criteria depend on the parser choice.

## Handoff

- Done: part 2, the plan's last part. Recommendation for D15: write our own lossless DBML parser in `dbtablesketch-core` (`crates/dbtablesketch-core/src/dbml/`) on `logos` 0.16 and `rowan` 0.17 (both MIT OR Apache-2.0), in `core.wasm`, with `dbml-rs` and `@dbml/core` as references only. Measured: `dbml-rs` grammar 66 ms native and 100 ms WebAssembly on 2,000 tables (1,389,434 bytes); its checker is quadratic in refs (`analyzer/mod.rs:402`), 3.8 s native and 2.2 s WebAssembly, and its panic traps the instance; it adds 74,804 gzip (grammar) or 101,746 (with checker), which would put `core.wasm` at 427,347 against `coreGzipBytes` 360,000. `logos` plus `rowan` lossless tokens and tree: 19.62 ms on 2,000 tables in WebAssembly, round trip exact, plus 13,287 gzip. `dbml-rs` upkeep: one maintainer, five releases in four years, last 2026-03-31, no issue history. `pest_stack_guard`, `stacker` and `psm` are not in the WebAssembly build (part 1's open question). Parser layers, where it lives and the work for code mode are in `findings.md`, Recommendation. `cargo clean` ran in `spikes/dbml-rs/` and `spikes/dbml-rs/wasm-size/`. CI not checked (none for this branch, Base CI row).
- Left: the adviser takes the findings into D15 (`04-decisions.md`), `05-code-mode.md` (Libraries, How sync works), D11's DBML parser line and `PROGRESS.md` with a `docs/*` pull request and archives this plan folder; `phase-2-criteria` part 8 writes the code mode criteria from Recommendation, Work for code mode.
- Decisions: D1, D2; no new ones. Additions to the Code section, names kept: a 1,000 table point beside 500 and 2,000 (to see the checker's growth); the timing runs in WebAssembly too (Bun, `initSync`), not only natively; a fourth WebAssembly build with `logos` and `rowan` (`wasm-size/src/lossless_tokens.rs`, feature `lossless-libraries`) to measure the libraries of the recommended parser; the size builds are a separate package, `wasm-size/`, driven by `scripts/measure-wasm-size.ts`, since a `cdylib` with the `wasm-release` profile does not fit the spike binary; `.gitignore` now `target/` (both packages); `Cargo.toml` has `default-run` for the second binary.
- Files: `spikes/dbml-rs/` (`Cargo.toml`, `.gitignore`, `src/bin/measure-parse-speed.rs`, `wasm-size/` with `Cargo.toml`, `Cargo.lock`, `src/lib.rs`, `src/lossless_tokens.rs`, `scripts/measure-wasm-size.ts`, `results/speed-and-size.md`, `findings.md` Speed and size, License and upkeep, Recommendation, Sources), this README.
- Open questions: none.
