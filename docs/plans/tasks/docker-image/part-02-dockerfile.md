# Part 2: the Dockerfile

## Goal

A repository root `Dockerfile` (multi-stage, base images pinned by digest) that builds the WebAssembly modules with the checksum-checked wasm-bindgen CLI, the app's server build (`bun run build:server`), and the release `dbtablesketch` binary with the app embedded; the runtime stage has no shell (D2), runs as a numeric non-root user (SV-02.3), declares `VOLUME /data` with `DBTABLESKETCH_DATA_DIR=/data`, listens on `0.0.0.0:8080` with `EXPOSE 8080` (SV-02.4), has `HEALTHCHECK CMD ["/dbtablesketch", "healthcheck"]` (SV-02.5) and the OCI labels `source`, `version`, `revision`, `licenses` from build arguments (SV-02.8); a `.dockerignore` that keeps the context small.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-02.1, SV-02.3 to SV-02.5, SV-02.8; `scripts/build-wasm.ts` and `scripts/ci/install-wasm-bindgen.ts` (the WebAssembly build), `apps/web/package.json` (`build:server`), `rust-toolchain.toml`, `crates/dbtablesketch-server/src/assets.rs` (rust-embed reads `apps/web/build` at compile time).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The local build on 2026-12-16 took: `bun scripts/ci/install-wasm-bindgen.ts <folder>`, `WASM_BINDGEN=<folder>/wasm-bindgen bun run build:wasm` (in `apps/web`), `bun run build:server`, then `cargo build -p dbtablesketch-server --release --locked` (about a minute on the laptop with a warm registry); `dbtablesketch --version` printed `dbtablesketch 0.0.0` (the workspace version, D3).
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.3, SV-02.4, SV-02.5 and SV-02.8 (image) tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
