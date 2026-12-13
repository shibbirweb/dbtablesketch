# rust-core-wasm The app runs the Rust core as WebAssembly (#253, CR-04)

CR-04: the Rust core (CR-03, complete: 116 of 116 conformance checks natively) compiled to two WebAssembly modules, `core.wasm` (the document, every request, import jobs) and `import.wasm` (only the import parsers), loaded in the app's worker in place of the TypeScript core. It covers CR-04.1 to CR-04.12 in `docs/plans/acceptance/07-platform.md`: the two builds in CI with the pinned `wasm-bindgen` CLI, loading by relative URL with `instantiateStreaming` under the static base path, the conformance suite in a real Web Worker, equal results with the TypeScript core, `import.wasm` prefetched when idle and awaited by an import, recovery from a parser that overflows the stack or runs too long, the 1 MiB import within budget, size budgets, the memory panel's WASM memory, and the TypeScript core out of the app build.

Decisions D10 and D11 (`docs/plans/04-decisions.md`) and spike #307 (`docs/plans/archive/wasm-bundle-size/findings.md`, Build, Split, Recommendation) settle the build: `[profile.wasm-release]` (inherits `release`; `opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`), no `wasm-opt`, `wasm-bindgen = "=0.2.130"` with the CLI release binary checked by sha256, sizes as gzip level 9.

The work is eight parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue rust-core-wasm part N from docs/plans/tasks/rust-core-wasm/README.md.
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
| Worktree | `worktrees/rust-core-wasm` (the only feature worktree) | 2026-12-13 |
| Branch | `feat/rust-core-wasm` from `origin/develop` at `e6ff929`; each part pulls it first | 2026-12-13 |
| Commits | `<type>:[#253] summary` | 2026-12-13 |
| Pull request | #713 (draft; part 8 marks it ready) | 2026-12-13 |
| CI | every part | 2026-12-13 |
| Issues | #253 (CR-04, the feature); part sub-issues #705 to #712 (label `part`) | 2026-12-13 |
| Criteria | CR-04.1 to CR-04.12 (tests name them; the adviser ticks them at the fold) | 2026-12-13 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/rust-core-wasm`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; PF-01.5, PF-03.1, RL-09.2 and PG-11.2 are known near-flakes, re-run them once (`gh run rerun <run> --failed`) (a part that adds a CI job says so in Handoff: the adviser runs `sync-required-checks.ts` once the pull request's checks pass).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- `dbtablesketch-core` stays pure (CR-03.11). The parsers stay behind the `import` feature; `core.wasm` is built without it.
- The app keeps working on every commit: until part 7 switches the app to the WASM core, the TypeScript core stays the app's core and the WASM core runs in tests only.
- Never run Playwright locally; e2e, performance and the worker conformance run in CI.
- Rust tests name criteria with `// AC: <ID>` on the line above `#[test]` (never inside the function body: `scripts/acceptance.ts` reads the next `fn` line); TypeScript tests name them in their titles.
- Only part 7 changes what users see (the app on the WASM core): it adds the line under `## [Unreleased]` in `CHANGELOG.md`; earlier parts add none.
- Never read a file through a path with a glob or `..` outside the worktree.
- Rust: fmt, clippy, `cargo test --locked`, the harness, then `cargo clean`. WASM builds go to `target/`, cleaned the same way.
- Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/rust-core-wasm/`.

## Shared result files

- `crates/dbtablesketch-core-harness/passing-checks.txt`: only grows.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-wasm-crate-and-builds.md` | opus | #705 | `crates/dbtablesketch-wasm` with the core's message entry points, `[profile.wasm-release]`, the wasm32 target in `rust-toolchain.toml`, both modules built in CI with the sha256-checked `wasm-bindgen` CLI (CR-04.1) |
| 2 | `part-02-import-boundary.md` | opus | #706 | The import boundary (D1): the `import` module split into parsers (feature `import`, `import.wasm`) and sessions and apply (always built, `core.wasm`), with `core.wasm` taking a parsed result from outside and `import.wasm` exporting the sliced parse; native behavior and conformance unchanged |
| 3 | `part-03-worker-loads-wasm.md` | opus | #707 | A WASM `CoreClient` in the worker: both modules by relative URL with `instantiateStreaming`, content-hashed, under the `/dbtablesketch/` base path (CR-04.2), behind a switch the tests use |
| 4 | `part-04-conformance-in-worker.md` | opus | #708 | The conformance suite against the WASM core in a real Web Worker in CI with no check skipped (CR-04.3), and the equal-results checks against the TypeScript core (CR-04.4) |
| 5 | `part-05-import-module-loading.md` | opus | #709 | The import worker running `import.wasm`: fetched at low priority once the editor is idle, only on import under Save-Data (CR-04.5), and an import that waits for it (CR-04.6) |
| 6 | `part-06-import-recovery.md` | opus | #710 | A stack overflow or trap in `import.wasm` reported as a failed statement with a fresh instance (CR-04.7), and the time limit that terminates and restarts the import worker (CR-04.8) |
| 7 | `part-07-app-on-wasm.md` | opus | #711 | The app on the WASM core, the TypeScript core out of the app build with a CI check (CR-04.12), the memory panel's WASM memory (CR-04.11) |
| 8 | `part-08-budgets-and-speed.md` | opus | #712 | The `wasm` size budgets in `performance-budgets.json` checked by `scripts/bundle-size.ts` (CR-04.10), the 1 MiB import on the WASM core within budget in Chrome (CR-04.9); the pull request ready |

## Status

- [x] Plan drafted 2026-12-13.
- [x] Part 1 WASM crate and builds (CR-04.1)
- [ ] Part 2 The import boundary
- [ ] Part 3 The worker loads the WASM core (CR-04.2)
- [ ] Part 4 Conformance in a Web Worker (CR-04.3, CR-04.4)
- [ ] Part 5 import.wasm loading (CR-04.5, CR-04.6)
- [ ] Part 6 Import recovery (CR-04.7, CR-04.8)
- [ ] Part 7 The app on WASM (CR-04.11, CR-04.12)
- [ ] Part 8 Budgets and speed (CR-04.9, CR-04.10)

## Decisions

- D1 (2026-12-13, adviser): `import.wasm` runs in its own import worker, not in the core's worker, and the core keeps the import sessions. Reason: CR-04.8 asks for a time limit on the import worker (D3, upstream sqlparser #3000), and a WebAssembly call that never returns can only be stopped by terminating its worker, which must not hold the document; a stack overflow or trap (CR-04.7) then costs only the import worker's instance. So the parse is asynchronous from `core.wasm`'s side: the core worker sends the input to the import worker, which runs the existing sliced parse (`start_import_parse`, 20 ms slices, `progress`, `cancel` between slices) on `import.wasm` and sends back progress and the parsed result; `core.wasm` keeps the import session for `import.apply` and `import.discard`. The Rust side splits the `import` module into the parsers (behind the `import` feature, in `import.wasm` and native) and the sessions and apply (always built, in `core.wasm`); natively the core still parses in process, so the harness and conformance do not change. Part 2 makes the split and records the final interface (message names and payloads) here.
- D2 (2026-12-13, adviser): the app switches to the WASM core only in part 7, after the worker conformance and equal-results checks pass (part 4). Reason: every commit keeps a working app.
- D3 (2026-12-13, adviser): every part on Opus. Reason: WASM loading, worker messaging, recovery and size budgets are subtle.
- D4 (2026-12-13, part 1): no lint change. `#[wasm_bindgen]` builds under the workspace's `forbid(unsafe_code)` (natively and for `wasm32-unknown-unknown`, clippy clean), so the wasm crate keeps `[lints] workspace = true` and fact 3's fallback was not needed.
- D5 (2026-12-13, part 1): `import.wasm` exports the same `WasmCore` as `core.wasm` (built with the `import` feature) instead of a separate `WasmImportParser`. Reason: `import.parse` needs an open document, so a one-call parser would have to open one itself; the full `WasmCore` already proves the build carries the parsers (`new`, then `import.parse` run to the end) with no extra Rust for part 2 to delete. Part 2 replaces the export with the sliced parse (D1).
- D6 (2026-12-13, part 1): the JavaScript names of the entry points are camelCase (`handleMessage`, `hasPendingWork`, `runPendingWork`, `memoryBytes`, `messagesJson`, `byteLengths`) through `js_name`, so the worker's TypeScript reads as the rest of the app; the Rust names stay snake case.

## Handoff

- Done: part 1. `crates/dbtablesketch-wasm` (`src/lib.rs`, `src/environment.rs`, `src/bytes.rs`, `README.md`, `tests/wasm-core.test.ts`), `[profile.wasm-release]` in the root `Cargo.toml`, `wasm-bindgen = "=0.2.130"` (now in `exact-crate-pins.ts`), the build and install scripts with their tests, and the CR-04.1 workflow test (`scripts/ci/wasm-build.test.ts`). `dbtablesketch-core` unchanged.
- Entry points (`#[wasm_bindgen]`, JavaScript names per D6): `new WasmCore(appVersion)`, `handleMessage(messageJson: string, bytes: Uint8Array, byteLengths: Uint32Array): OutgoingMessages`, `hasPendingWork(): boolean`, `runPendingWork(): OutgoingMessages`, static `WasmCore.memoryBytes(): number` (linear memory, 64 KiB pages). `OutgoingMessages` has getters `messagesJson` (a JSON array of the messages in order), `bytes` and `byteLengths`; free it with `.free()`. Text that is not JSON is logged and dropped, as in the harness.
- Bytes shape (fact 6, `src/bytes.rs`): every `ArrayBuffer` in a message becomes `{ "$bytes": <index> }`; `bytes` is every buffer one after another and `byteLengths[index]` each one's length. Outgoing messages the same way. Part 3 writes the JavaScript side (replace buffers by indexes, concatenate; split `bytes` by `byteLengths` and put the buffers back). Inside the crate a buffer still becomes the core's marker, a JSON list of byte values (`Bytes::into_json`), because `Core::handle_message` takes a `Value`; for a 10 MiB import that list costs memory and time (about 24 to 32 bytes per byte value, verify), so part 2 or part 8 may give the core a direct way in for bytes.
- Environment: `Date.now` and `crypto.getRandomValues` (in chunks of 65,536 bytes) through `wasm-bindgen` imports; no `js-sys` or `web-sys`.
- Build: `bun scripts/build-wasm.ts [--out <folder>]` (CLI from `WASM_BINDGEN` or `PATH`, version checked against the crate's pin), two `cargo build -p dbtablesketch-wasm --profile wasm-release --target wasm32-unknown-unknown --locked` runs (`--features import` for `import`), each followed by `wasm-bindgen --target web`. Output in `target/wasm-modules/` (ignored with `/target/`): `core/core_bg.wasm`, `core/core.js`, `core/core.d.ts`, and `import/import_bg.wasm`, `import/import.js`, `import/import.d.ts`. The glue's default URL is `<module>_bg.wasm` next to its `.js`. `wasm-bindgen` warns that `strip = true` removes the `target_features` section; the modules still run (module test), so the spike's profile stays.
- CLI install: `bun scripts/ci/install-wasm-bindgen.ts <folder>` downloads the release archive for Linux x64 or macOS arm64, refuses it unless its sha256 equals the one committed in `scripts/ci/wasm-bindgen-version.ts` (Linux `9687f3bb...3227f`, macOS `b90ddb93...09444`, both checked on 2026-12-13 against the `.sha256sum` assets and GitHub's digests), unpacks it and adds it to `GITHUB_PATH` on CI.
- CI: four steps added to the Ubuntu `rust` job after the WebAssembly build steps (install, build, module test; the pins step renamed). No new job, so `sync-required-checks.ts` is not needed. `changes.ts` routes `scripts/build-wasm.ts`, `scripts/ci/install-wasm-bindgen.ts` and `scripts/ci/wasm-bindgen-version.ts` to the `rust` area.
- Sizes (gzip level 9, local build 2026-12-13): `core` 270,605 bytes (886,102 raw), `import` 830,202 bytes (2,632,637 raw), total 1,100,807. `import` holds the whole core as well until part 2 trims it to the parsers; CI prints the sizes in the "Build core.wasm and import.wasm (CR-04.1)" step for part 8.
- Left: parts 2 to 8.
- Decisions: D4 to D6 (part 1).
- Files: `crates/dbtablesketch-wasm/`, `Cargo.toml`, `Cargo.lock`, `scripts/build-wasm.ts`, `scripts/build-wasm.test.ts`, `scripts/ci/wasm-bindgen-version.ts`, `scripts/ci/wasm-bindgen-version.test.ts`, `scripts/ci/install-wasm-bindgen.ts`, `scripts/ci/wasm-build.test.ts`, `scripts/ci/exact-crate-pins.ts`, `scripts/ci/changes.ts`, `.github/workflows/ci.yml`, this README.
- Pull request: #713 (draft).
- Open questions: none.
