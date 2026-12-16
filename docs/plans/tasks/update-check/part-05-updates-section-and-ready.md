# Part 5: the Updates section, and the pull request ready

## Goal

The Updates section on `/settings/instance`: the mode (`off`, `manual`, `daily`), the running version and channel, Check for updates, the offered release (version, date, notes shown as text never HTML, a link, the upgrade command: `docker pull ghcr.io/shibbirweb/dbtablesketch:latest` or `:beta` when the image sets `DBTABLESKETCH_INSTALL_METHOD=docker`, else a link to the release's binaries), "Could not check for updates" with the time, "You are on the latest version" and "Update check works on release builds"; `DBTABLESKETCH_INSTALL_METHOD=docker` in the image; the CHANGELOG line; the pull request description and `gh pr ready` (SV-08.1, SV-08.2 page half, SV-08.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-08.
3. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Known facts

1. Playwright routes the app's own `/api/instance/update-check` answers (D3). The instance-settings plan's D10 kept the mode off the page until now; this part puts it back.
2. The CHANGELOG says only what works: on a self-hosted server the admin can turn on an update check (manual or daily) in Instance settings and sees the newer release with its notes and the upgrade command.
2. Detailed by the adviser just before this part starts.

## Code

1. Detailed by the adviser just before this part starts, from the previous part's Handoff.

## Steps

1. `git pull` on `feat/update-check`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust: fmt, clippy, `cargo test -p dbtablesketch-server --locked`, `bun scripts/ci/crate-licenses.ts`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-08.1, SV-08.2 and SV-08.6 tests pass in CI, every check on the head commit passes and the pull request is ready for review.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
