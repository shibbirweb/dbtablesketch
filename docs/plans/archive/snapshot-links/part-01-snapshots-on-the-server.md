# Part 1: Snapshots on the server

## Goal

The server keeps a frozen copy for anyone, within its limits, and lets it go when its time is over.

## Read first

1. This plan's README.
2. PG-01.5, PG-02.3, PG-05 and PG-07 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), D22 in `docs/plans/04-decisions.md`.
3. The files the Code section names.

## Known facts

- `features/sharing/share_id.rs` makes and reads ids of this form and hides them in `Debug`; the request log hides what follows `SHARE_ID_PATH_PREFIXES`; the framing and robots headers are in `routes.rs`.
- The server reads a document with the Rust core when a diagram is saved (SV-06.7), and counts sign-in tries for each client address (SV-04.12).
- Instance settings are a registry (`features/instance/settings.rs`); `playground_open` and `playground_table_cap` are there.

## Code

Files: `crates/dbtablesketch-server/src/features/snapshots/` (new), `features/instance/settings.rs`, `infrastructure/db/`, a migration for each database, `routes.rs`, `logging.rs`, `tests/`, `docs/plans/09-core-interface.md`.

1. **`POST /api/snapshots`** without a session: 201 with the id; `playground_closed`, `table_cap`, `invalid_document`, the body limit and 30 an hour for one address with `Retry-After`.
2. **`GET /api/snapshots/{id}`**: the bytes that were sent and the date; 405 to every other method.
3. **Expiry** (PG-05): dates stored from the first day by the rules, enforced only while `snapshot_expiry` is on; an expired one answers 410 and its document is deleted. Say in Decisions when old ones nobody opens are deleted.
4. **The pages** at `/snapshot/` open signed out with the shared pages' headers.
5. **Tests**: every rule with a moved clock, two addresses, both databases.

## Steps

1. `git pull` on `feat/snapshot-links`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-05.1, PG-05.2, PG-05.4, PG-07.4 and PG-01.5 have Rust tests, PG-05.3, PG-02.3 and PG-07.3 their server's side.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No answer and no log line has the id of a snapshot beside an address.
- Tick this part in README Status and rewrite README Handoff.
