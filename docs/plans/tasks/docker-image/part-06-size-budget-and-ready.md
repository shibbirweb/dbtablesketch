# Part 6: the size budget, and the pull request ready

## Goal

`performance-budgets.json` gains a `docker` block with `compressedBytes` set from the first real `linux/amd64` image plus about 10%, and `docker.yml` fails when the image's compressed size is over it (SV-02.9); the `CHANGELOG.md` line; the pull request description and `gh pr ready`.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-02.9; `performance-budgets.json` and the script that reads it for the WebAssembly sizes (as the pattern).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. The CHANGELOG line says only what a user can do once an image is published (the image exists from the first release after this merges): run DBTableSketch with Docker, one volume, port 8080, every feature.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/docker-image`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bun test scripts/ci` and `bun run check`; at most one local `docker build` and a short `docker run` to check the image; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (and the Docker workflow's runs) and fix what this part broke.

## Done when

- When the SV-02.9 tests pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
