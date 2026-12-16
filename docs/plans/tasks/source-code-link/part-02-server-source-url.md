# Part 2: the server's source URL

## Goal

The server reads `DBTABLESKETCH_SOURCE_URL` like its other settings (an `http` or `https` URL, exit 2 on a bad value, SV-01.6) and `GET /api/instance/public` answers `source_url`: the setting when set, else part 1's computed link (D1) (SV-09.3 server half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-09.3 and SV-01.6.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. `DBTABLESKETCH_PUBLIC_URL` (`PUBLIC_URL_SETTING` in `src/config.rs`) is the pattern to copy: a `SettingDefinition`, a field in `Settings`, a `with_*` on `AppState`.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/source-code-link`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-09.3 Rust tests (the setting's value answered as `source_url`, the computed link without it, a bad value refused with exit 2) pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
