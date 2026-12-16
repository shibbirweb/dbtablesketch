# Part 4: the diagram size bound

## Goal

The startup setting `DBTABLESKETCH_MAX_DIAGRAM_BYTES` (flag, variable, file key, `--help`, `config.example.toml`; default 64 MiB) bounds the diagram routes' bodies in place of the 32 MiB constant (D4); above it 413 `diagram_too_large`; the editor on the server build shows that message as the save's reason and keeps the unsaved changes.

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-05.8 and SV-01.7 (every setting's definition).
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. server-storage's D8 put `DIAGRAM_BODY_LIMIT_BYTES` (32 MiB) in `features/diagrams/routes.rs` and maps a too-large body to `body_too_large`; the thumbnail route keeps its own 256 KiB limit and code.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/instance-settings-and-accounts`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web`, `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the new Playwright tests) and fix what this part broke.

## Done when

- When the SV-05.8 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password or session token in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
