# Part 2: the Dockerfile

## Goal

A repository root `Dockerfile` (multi-stage, base images pinned by digest) that builds the WebAssembly modules with the checksum-checked wasm-bindgen CLI, the app's server build (`bun run build:server`), and the release `dbtablesketch` binary with the app embedded; the runtime stage has no shell (D2), runs as a numeric non-root user (SV-02.3), declares `VOLUME /data` with `DBTABLESKETCH_DATA_DIR=/data`, listens on `0.0.0.0:8080` with `EXPOSE 8080` (SV-02.4), has `HEALTHCHECK CMD ["/dbtablesketch", "healthcheck"]` (SV-02.5) and the OCI labels `source`, `version`, `revision`, `licenses` from build arguments (SV-02.8); a `.dockerignore` that keeps the context small.

## Read first

1. This plan's README (Rules, Decisions D2, D3, D5, Handoff: part 1's command).
2. `docs/plans/acceptance/07-platform.md`, SV-02.1, SV-02.3 to SV-02.5 and SV-02.8.
3. `scripts/build-wasm.ts` lines 1 to 60 and `scripts/ci/install-wasm-bindgen.ts` lines 1 to 40 (the WebAssembly build and the pinned, checksum-checked wasm-bindgen CLI), `apps/web/package.json` (`build:wasm`, `build:server`), `package.json` (`packageManager`: Bun 1.4.4), `rust-toolchain.toml` (1.100.1, `wasm32-unknown-unknown`), `Cargo.toml` (workspace version, D3).
4. `crates/dbtablesketch-server/src/assets.rs` lines 25 to 35 (rust-embed reads `apps/web/build` when the binary compiles) and `src/config.rs`'s `HOST_SETTING`, `PORT_SETTING` and the data folder setting (the variables the image sets).
5. `.github/workflows/ci.yml` lines 47 to 145 (how CI builds WebAssembly and the server; the steps the Dockerfile repeats) and `.gitignore` (what `.dockerignore` should also leave out).

## Known facts

1. Checked 2026-12-16 on `da1d94fa`: the local build that works is `bun install --frozen-lockfile`, `bun scripts/ci/install-wasm-bindgen.ts <folder>`, `WASM_BINDGEN=<folder>/wasm-bindgen bun run build:wasm` (in `apps/web`), `bun run build:server` (in `apps/web`, writes `apps/web/build`), then `cargo build -p dbtablesketch-server --release --locked`. rust-embed embeds `apps/web/build` at compile time, so the app is built before the binary.
2. D2, recommended runtime: `gcr.io/distroless/cc-debian12:nonroot` (glibc, CA certificates for SV-08's later GitHub request, user 65532, no shell), with the builder on the matching Debian (`rust:1.100.1-slim-bookworm` or `rust:1.100.1-bookworm`) so the glibc binary runs there; a static musl binary on `distroless/static` is smaller but needs a musl C toolchain for `sqlx`'s bundled SQLite. Pick by a real build and record sizes in the Decisions.
3. The builder needs Bun as well: copy the binary from `oven/bun:1.4.4` (pinned by digest) rather than a script install. Every base image is pinned `name:tag@sha256:...`; record how the digests were read (`docker buildx imagetools inspect`).
4. `/data`: distroless has no shell to `mkdir` or `chown`, so make `/data` in the builder (`mkdir -p /data` then the runtime stage `COPY --from=build --chown=65532:65532 /data /data`); `VOLUME /data` after it, so a fresh named volume starts with that owner (SV-02.3) and Docker copies it.
5. Runtime environment: `DBTABLESKETCH_DATA_DIR=/data`, `DBTABLESKETCH_HOST=0.0.0.0`, `DBTABLESKETCH_PORT=8080`; `EXPOSE 8080`; `USER 65532:65532`; `ENTRYPOINT ["/usr/local/bin/dbtablesketch"]` (no `CMD` needed, the binary serves by default); `HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 CMD ["/usr/local/bin/dbtablesketch", "healthcheck"]` (part 1: it reads the same variables, so no flags).
6. Labels from build arguments with defaults: `ARG VERSION=0.0.0` and `ARG REVISION=unknown`; `LABEL org.opencontainers.image.source="https://github.com/shibbirweb/dbtablesketch" org.opencontainers.image.version=$VERSION org.opencontainers.image.revision=$REVISION org.opencontainers.image.licenses="AGPL-3.0-only"` (SV-02.8), plus `title` and `description`. Part 3 passes the real values in CI; part 5 checks `--version` against the tag (D3).
7. Build cache: `RUN --mount=type=cache` for Bun's install cache, the cargo registry and `target/` keeps rebuilds quick; the final `COPY` takes the binary out of the cached `target/` first (a cache mount is not in the layer).
8. Laptop: one `docker build` of the image (it takes several minutes the first time) and one `docker run -d -p 8080:8080 -v <volume>:/data` with a `curl` of `/api/health` and `docker inspect --format '{{json .State.Health}}'`, then `docker rm -f` and `docker volume rm`. Port 8080 is free (the owner's local server was stopped). Record the image's size (`docker image ls`) in Handoff for part 6.

## Code

Files: new `Dockerfile` and `.dockerignore` at the repository root, this plan's README.

1. `.dockerignore`: `.git`, `node_modules` (every level), `target`, `apps/web/build`, `apps/web/src/lib/core/wasm-modules`, `.svelte-kit`, `website` (not needed by the image), `docs`, test outputs (`test-results`, `playwright-report`, `coverage`), `worktrees`, `.claude`, `.env*` (but `!.env.example` if it is read), so the context holds only what the build reads.
2. `Dockerfile`, a `build` stage (facts 1 to 4, 7) and a runtime stage (facts 2, 4 to 6), with a short comment over each step naming the criterion it serves (SV-02.1, SV-02.3, SV-02.4, SV-02.5, SV-02.8). The workspace's other crates build only as the server needs them (`cargo build -p dbtablesketch-server`).
3. No CI change in this part (part 3 writes `docker.yml`); Handoff names the image's size, the base images and digests, the build time on the laptop, and what part 3 should pass as build arguments.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.3, SV-02.4, SV-02.5 and SV-02.8 (image) tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
