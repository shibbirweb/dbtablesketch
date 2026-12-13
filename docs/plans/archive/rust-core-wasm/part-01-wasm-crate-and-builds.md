# Part 1: the WASM crate and both builds (CR-04.1)

## Goal

A new crate `crates/dbtablesketch-wasm` exposes the core to JavaScript through `wasm-bindgen`, and CI builds it twice with `[profile.wasm-release]` and the sha256-checked `wasm-bindgen` CLI: `core.wasm` without the `import` feature and `import.wasm` with the import parsers (CR-04.1). A Bun test loads `core.wasm` and gets an answer to `hello`.

## Read first

1. This plan's README (Rules, Decisions D1 to D3).
2. `docs/plans/archive/wasm-bundle-size/findings.md`, sections Build and Budgets only.
3. `crates/dbtablesketch-core/src/core.rs` (`CoreEnvironment`, `Core::new`, `handle_message`, `has_pending_work`, `run_pending_work`), `crates/dbtablesketch-core/Cargo.toml` (features), `crates/dbtablesketch-core/src/protocol/` (the bytes marker: `BYTES_MARKER`, `Bytes`).
4. `crates/dbtablesketch-core-harness/src/main.rs` (how a host feeds the core: environment, bytes, pending work) and `crates/dbtablesketch-core-harness/tests/native-rust-core.test.ts` (how a Bun test names CR-03.3).
5. The root `Cargo.toml`, `rust-toolchain.toml`, the `rust` job in `.github/workflows/ci.yml`, `scripts/ci/exact-crate-pins.ts`, `scripts/ci/crate-licenses.ts`, `scripts/ci/core-has-no-io.ts`.
6. `scripts/acceptance.ts` `collectTests` (TypeScript tests are read only under `scripts`, `apps`, `packages` and `website`; Rust tests under `crates`) and `scripts/ci/workflow-gates.test.ts` (how `CR-03.3` is named: a script test that reads `ci.yml`).

## Known facts

1. Spike #307 settled the build (README, findings Build): `[profile.wasm-release]` in the root `Cargo.toml` with `inherits = "release"`, `opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"`, `strip = true`; `cargo build --profile wasm-release --target wasm32-unknown-unknown`; no `wasm-opt`, no binaryen. `rust-toolchain.toml` already lists `wasm32-unknown-unknown`.
2. `wasm-bindgen = "=0.2.130"` in the crate; the CLI 0.2.130 from the GitHub release `wasm-bindgen-0.2.130-x86_64-unknown-linux-musl.tar.gz`, checked against its `.sha256sum` asset (verify the asset names on the release page before writing the checksum). Commit the expected sha256 in the repository (a script constant or a small file), never trust the downloaded `.sha256sum` alone. Locally, use the `aarch64-apple-darwin` asset the same way, unpacked into `~/prefetch/dbtablesketch/rust-core-wasm/`.
3. The workspace forbids `unsafe_code` (`[workspace.lints.rust]`). `#[wasm_bindgen]` expands to unsafe code (verify): if `forbid` stops the build, give the wasm crate its own `[lints]` table that copies the workspace's with `unsafe_code = "deny"` and allows it only on the generated items, and record that as a Decision. `dbtablesketch-core` keeps `forbid`.
4. `dbtablesketch-core` stays pure (CR-03.11, `core-has-no-io.ts`): the clock and random bytes come in through `CoreEnvironment`. In the wasm crate implement it with `wasm-bindgen` imports of `Date.now` and `crypto.getRandomValues` (both exist in a Web Worker and in Bun), without adding `js-sys` or `web-sys` unless a binding cannot be written by hand (then pin exactly and record why).
5. One crate, two builds: a crate feature `import` that turns on `dbtablesketch-core/import`, with `dbtablesketch-core` taken with `default-features = false`. `core.wasm` = the crate without `import`; `import.wasm` = with `import`. What `import.wasm` exports is settled in part 2 (D1); in this part it exports only what the core's existing import code gives without new Rust in the core: a `WasmImportParser` (or a free function) that runs `import.parse` to the end in one call on a private `Core` and returns its messages, enough to prove the build carries the parsers. Part 2 replaces it.
6. Messages cross as JSON text (`serde_json`), arrays of outgoing messages likewise. File bytes are the problem: the core's bytes marker is a list of byte values, far too slow for a 10 MiB import. Pass bytes beside the JSON: the JavaScript side replaces each `ArrayBuffer` with `{ "$bytes": <index> }` and passes the buffers as a separate argument (for example `Vec<Uint8Array>`-like `Box<[JsValue]>`, or one concatenated `Vec<u8>` plus lengths), the Rust side turns them into the core's `Bytes`; outgoing bytes (`export`) the same way back. Choose the shape, write it in the crate's doc comment and in Handoff; part 3 writes the JavaScript side.
7. CI must not gain a required job name in this part unless needed: add the steps to the `rust` job on `ubuntu-latest` (after the existing WebAssembly build steps), so `sync-required-checks.ts` is not needed. Steps: install the CLI with the checksum check, build both modules with `scripts/build-wasm.ts`, run the Bun test of step 4 of Code, print both files' gzip level 9 sizes (part 8 sets budgets from them).
8. `crate-licenses.ts` checks new crates' licenses (`wasm-bindgen` is MIT or Apache-2.0); `exact-crate-pins.ts` should also require `wasm-bindgen` to be pinned exactly (the CLI must match it).

## Code

Files: `crates/dbtablesketch-wasm/` (`Cargo.toml`, `src/lib.rs`, `src/environment.rs`, `src/bytes.rs`, `README.md`), root `Cargo.toml` (profile), `Cargo.lock`, `scripts/build-wasm.ts`, `scripts/ci/wasm-bindgen-version.ts` or a constant in `build-wasm.ts` (version and sha256 of the Linux and macOS assets), `scripts/ci/exact-crate-pins.ts`, `.github/workflows/ci.yml`, `crates/dbtablesketch-wasm/tests/wasm-core.test.ts`, the CR-04.1 script test (step 4), `.gitignore` (the build output), this plan's README.

1. The crate:
   ```
   #[wasm_bindgen] pub struct WasmCore { core: Core, environment: BrowserEnvironment }
   #[wasm_bindgen] impl WasmCore {
     #[wasm_bindgen(constructor)] pub fn new(app_version: String) -> WasmCore
     pub fn handle_message(&mut self, message_json: &str, <bytes per fact 6>) -> <messages per fact 6>
     pub fn has_pending_work(&self) -> bool
     pub fn run_pending_work(&mut self) -> <messages per fact 6>
     pub fn memory_bytes() -> f64   // the linear memory's size, for CR-04.11 later
   }
   ```
   `BrowserEnvironment` implements `CoreEnvironment` with the imports of fact 4.
2. `scripts/build-wasm.ts`: for each of `core` and `import`, `cargo build -p dbtablesketch-wasm --profile wasm-release --target wasm32-unknown-unknown --locked` (plus `--features import` for `import`), then `wasm-bindgen --target web --out-dir <output>/<module> --out-name <module>` on `target/wasm32-unknown-unknown/wasm-release/dbtablesketch_wasm.wasm` (copy it aside between the two builds, since both write the same file). Output folder: `target/wasm-modules/` by default, `--out <folder>` to change it (part 3 points it into the app). The CLI path from `WASM_BINDGEN` or `PATH`; the script checks `wasm-bindgen --version` equals the crate's pin and fails otherwise.
3. CI steps of fact 7; the download checks the sha256 against the committed value before unpacking.
4. `tests/wasm-core.test.ts` (Bun): reads the built `core` module from the output folder, instantiates it with the generated `--target web` glue (`initSync` with the file's bytes), sends `hello` and checks the answer's capabilities list no `import:` format; loads `import` and checks it parses a two-table PostgreSQL text. This Bun test is not named after a criterion (`acceptance.ts` does not read `crates/` TypeScript files). The criterion is named the way CR-03.3 is (Read first 6): a test in `scripts/ci/workflow-gates.test.ts` (or a new `scripts/ci/wasm-build.test.ts`) titled `CR-04.1 ...` that reads `ci.yml` and checks the `rust` job installs the pinned CLI with the committed sha256, builds both modules with `scripts/build-wasm.ts` and runs the module test; plus unit tests of `build-wasm.ts`'s pure parts (the version check, the checksum compare) in `scripts/`.
5. The crate README: what each module carries, how to build locally (the CLI download and checksum), where the files go.

## Steps

1. `git pull` on `feat/rust-core-wasm`.
2. Follow the Code section. Locally: `cargo fmt --all`, `cargo clippy --all-targets --locked -- -D warnings`, `cargo test --locked`, `bun scripts/build-wasm.ts` with the downloaded macOS CLI, `bun test crates/dbtablesketch-wasm/tests/`, `bun run check`, `bun scripts/ci/exact-crate-pins.ts`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`. Note both modules' gzip level 9 sizes.
3. Commit (`feat:[#253] ...`, `ci:[#253] ...`) with this README's Status and Handoff, push, wait for CI on the head commit (29 check runs) and fix what this part broke.

## Done when

- When CI's `rust (ubuntu-latest)` job downloads the checksum-checked CLI, builds `core.wasm` and `import.wasm` with `wasm-release`, the module test passes on both, the `CR-04.1` workflow test passes, and every check on the head commit passes.

## Review before ending

- `dbtablesketch-core` unchanged apart from what fact 5 needs (ideally nothing); `forbid(unsafe_code)` kept there; no `wasm-opt`; `cargo clean` ran after the last cargo command; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff: the entry points and the bytes shape (fact 6), the output folder, the CLI install, both gzip sizes, any lint Decision (fact 3).
