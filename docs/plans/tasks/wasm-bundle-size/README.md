# wasm-bundle-size Spike: the core as WASM, `core.wasm` and `import.wasm` sizes (#307)

The second step of milestone 0.2.0 (Phase 1b). D11 in `docs/plans/04-decisions.md` sets a WASM target of about 2 MB compressed and splits the Rust core in two: `core.wasm` (model, validation, layout, export, search) loads at startup, and `import.wasm` (the SQL, DBML and Rails parsers) is prefetched right after the page loads. It says to "revisit the split boundary if the size spike shows a better one". Spike #306 settled the SQL parser (D3: sqlparser-rs with our own splitter and AST reader) and asked this spike to measure its WASM size with and without its default `recursive-protection` feature, and its speed in WebAssembly (only native speed was measured).

This spike builds stand-ins for both modules to `wasm32-unknown-unknown`, measures raw, gzip and brotli sizes across build settings, times the 1 MiB PF-03.1 dump in WebAssembly, and ends with a recommendation for D11: the split boundary, the build settings, the tools to pin and the size budgets to add to `performance-budgets.json` (PF-03.2).

The spike code lives on the spike branch only and is never merged, as spike #306 (`spike/sqlparser-coverage`) and SPIKE-01 did. The adviser takes the findings into `develop` with a `docs/*` pull request and archives this plan folder there.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue wasm-bundle-size part N from docs/plans/tasks/wasm-bundle-size/README.md.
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
| Worktree | `worktrees/wasm-bundle-size` (the only feature worktree) | 2026-12-12 |
| Branch | `spike/wasm-bundle-size` from `origin/develop` at `1d677d5`; never merged (D1); each part pulls it first | 2026-12-12 |
| Commits | `chore:[#307] summary` for spike code, `docs:[#307] summary` for the plan and findings | 2026-12-12 |
| Pull request | none: the branch is never merged (D1); the adviser's `docs/*` pull request carries the findings | 2026-12-12 |
| CI | none: no pull request, and the spike crates are outside the Cargo workspace. Each part builds and measures locally, then runs `cargo clean`, and writes "CI not checked" in Handoff | 2026-12-12 |
| Issues | #307 (the spike, milestone 0.2.0); part sub-issues #646, #647, #648 (label `part`) | 2026-12-12 |
| Criteria | none (a spike); it confirms or changes the WASM split and size target of D11 in `docs/plans/04-decisions.md`, and proposes the WASM budgets PF-03.2 says Phase 1b adds | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session, except what the CI row changes: there is no pull request and no CI, so no CHANGELOG line, and nothing in `apps/`, `website/`, `crates/` or `packages/` changes.
- Commit only to `spike/wasm-bundle-size`, push only to it, after every commit, with this README's Status and Handoff staged in the commit that ends the part. Never merge, never rewrite history, never open a pull request.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Spike code goes only in `spikes/wasm-bundle-size/`, in standalone Cargo packages with their own empty `[workspace]` table and their own `.gitignore` (`/target/`, `/pkg/`). Built `.wasm` files are never committed; the results files hold their sizes. After the last cargo command of the part run `cargo clean` in every spike package it built.
- Tools (`wasm-bindgen-cli`, binaryen's `wasm-opt`) are installed into `~/prefetch/dbtablesketch/wasm-bundle-size/tools/`, never globally; the Rust target is added with `rustup target add wasm32-unknown-unknown` for the pinned toolchain (`rust-toolchain.toml`). Say the exact versions in `findings.md`.
- Sizes are bytes of the file as it would be served: raw, gzip at level 9, brotli at quality 11 (`Bun.gzipSync`, `node:zlib` `brotliCompressSync` on Bun). Never run Playwright or a browser test on the laptop; speed in WebAssembly is measured on Bun.
- Human-readable names (AGENTS.md, Naming), no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/wasm-bundle-size/`.

## Shared result files

- `findings.md` in this folder: each part adds its own section (part 1 Import module, part 2 Core module, part 3 Recommendation). Numbers are copied from the spike's output files, never typed from memory.
- `spikes/wasm-bundle-size/results/`: the spike's own output (markdown), rewritten by each run.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-import-module.md` | opus | #646 | An `import.wasm` stand-in (spike #306's splitter and extraction on sqlparser 0.64.0 behind wasm-bindgen) built with several settings; sizes, and the 1 MiB dump timed in WebAssembly on Bun against native; `results/import-module.md` and the Import module section |
| 2 | `part-02-core-module.md` | opus | #647 | A `core.wasm` stand-in (the protocol's model types, the message envelope, open a diagram and answer a few requests through serde_json and wasm-bindgen) built with the same settings; its fixed cost, and how far its size reaches toward the 2 MB target; `results/core-module.md` and the Core module section |
| 3 | `part-03-recommendation.md` | opus | #648 | The split boundary, build settings, pinned tools, WASM budgets for `performance-budgets.json`, whether the live site compresses `.wasm`, and a recommendation for D11 in `findings.md` |

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 Import module (2026-12-12, commit `3c5c7a5` and the findings commit)
- [x] Part 2 Core module (2026-12-12, commit `380fe4a` and the findings commit)
- [x] Part 3 Recommendation for D11 (2026-12-12, the spike commit and the findings commit)

## Decisions

- D1 (2026-12-12, adviser): the spike branch is never merged, no pull request, no CI; the findings reach `develop` through the adviser's `docs/*` pull request. Reason: spike #306 and SPIKE-01 did the same, and the real `crates/dbtablesketch-wasm` is written fresh once D11 is settled.
- D2 (2026-12-12, adviser): the `import.wasm` stand-in reuses spike #306's statement splitter and extraction (from `origin/spike/sqlparser-coverage`) instead of new code. Reason: that is the reading code the recommendation in D3 describes, so its size and speed are what CR-03 would ship.
- D3 (2026-12-12, adviser): wasm-bindgen as the boundary, as `10-architecture.md` plans for `crates/dbtablesketch-wasm/` (`src/lib.rs`, a wasm-bindgen entry), and serde_json for the messages, since the protocol is JSON today. Reason: measure what the real module would carry, not a smaller boundary we would not use.
- D4 (2026-12-12, adviser): every part on Opus. Reason: build settings, size attribution and judging a split boundary are subtle work, not mechanical steps.

## Handoff

- Done: part 3, the plan's last part. `spikes/wasm-bundle-size/check-wasm-serving.ts` (responses saved in `~/prefetch/dbtablesketch/wasm-bundle-size/serving/`, `results/wasm-serving.md`) and `try-wasm-opt-flags.ts` (`results/wasm-opt-flags.md`), and the Serving, Build, Split, Budgets and Recommendation sections of `findings.md`. GitHub Pages serves `.wasm` as `application/wasm` with gzip only (about level 9), and Cloudflare in front of it keeps that gzip, so gzip is what counts. Build: `[profile.wasm-release]` (inherits `release`, `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`), no `wasm-opt` (`-Oz` is 6% to 12% larger gzip; only `-O1` is smaller, by 0.5% and 0.1%), sqlparser `std` only, wasm-bindgen 0.2.130 from the release binary, `targets = ["wasm32-unknown-unknown"]`. Split: keep it, `import.wasm` prefetched at low priority when idle. Budgets: a `wasm` block (`coreGzipBytes`, `importGzipBytes`, `totalGzipBytes` never above 2,000,000), set from CI when CR-04 builds the real modules. Exact replacement lines for D10 and D11 and what CR-04 builds in are in Recommendation. `cargo clean` ran in both spike packages. CI not checked (no pull request, per the CI row).
- Left: the adviser takes the findings into D10, D11 and `PROGRESS.md` on a `docs/*` branch and archives this plan folder; the plan is done.
- Decisions: none new. Additions to the Code section, names kept: the serving check also asks with Chrome's `Accept-Encoding: gzip, deflate, br, zstd` (Cloudflare's free plan defaults to zstd), and compares the received bytes with the spike's gzip 9 and brotli 11 of the decoded file; it saves the documentation pages it quotes; the `wasm-opt` try is a new script, `try-wasm-opt-flags.ts`, with six flag sets in one run (none, `-Oz`, `-Oz --converge`, `-Os`, `-O2`, `-O1`). The rebuilt core's brotli differs by 4 to 38 bytes from part 2's (raw and gzip equal); not chased.
- Files: `spikes/wasm-bundle-size/` (`check-wasm-serving.ts`, `try-wasm-opt-flags.ts`, `results/wasm-serving.md`, `results/wasm-opt-flags.md`, README), this folder's `findings.md`.
- Open questions: none. Points for the owner in Recommendation: where the DBML parser lives once code mode (D15) needs it, and whether brotli is worth a Cloudflare compression rule (not tried).
