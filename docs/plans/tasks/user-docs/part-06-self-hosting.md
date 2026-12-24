# Part 6: Self-hosting

## Goal

Somebody runs a server for others and keeps it safe.

## Read first

1. This plan's README and part 5's Handoff.
2. `docs/plans/acceptance/07-platform.md` and `05-sharing-teams.md` (ticked ones), `crates/dbtablesketch-server/src/config.rs`.
3. The files the Code section names.

## Known facts

- The settings are `DBTABLESKETCH_*` variables or a file; SQLite in `/data` or PostgreSQL 15 and later.

## Code

Files: `docs/wiki/self-hosting/` (`docker.md`, `binaries.md`, `configuration.md`, `database.md`, `https-and-proxy.md`, `backup-and-upgrade.md`, `accounts-and-settings.md`), `docs/wiki/sharing/` (`public-link.md`, `embeds.md`).

1. **Docker and binaries** from the first start to the admin's account, and a compose file that was started once in CI or by hand if Docker is there.
2. **Every setting** with its default, and a test that compares the page with the names in `config.rs`.
3. **HTTPS**: the public URL, `TRUST_PROXY` and why it must only be on behind a proxy; one example for each of two proxies.
4. **Backup and upgrade** for both databases, restoring too.
5. **Accounts, sign-up, the playground, the update check, a forgotten password.**
6. **Sharing**: public link, embed, preview image, taking it back.

## Steps

1. `git pull` on `docs/user-docs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The settings test fails for a setting without a row.
- `bun test website scripts/ci` and `bun run check` pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every name of a menu, button and field was looked up in `i18n/`, not remembered.
- Tick this part in README Status and rewrite README Handoff.
