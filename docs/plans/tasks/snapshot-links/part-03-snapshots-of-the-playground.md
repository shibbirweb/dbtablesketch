# Part 3: Snapshots of the playground

## Goal

A playground diagram is shared from a server without an account, and whoever gets the link looks at it and takes a copy.

## Read first

1. This plan's README and part 2's Handoff.
2. PG-07 and PG-05.3 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `shared-diagram-page.svelte` and `shared-view.svelte` show a document read-only and say why one does not open; opening a copy signed out goes to `/draw`, signed in to a draft (PG-04.4).

## Code

Files: `features/sharing/`, `routes/snapshot/[snapshotId]/` (new), `routes/draw/`, `lib/server-api/`, `routes/settings/instance/`, `features/design-preview/`.

1. **Create snapshot link** in the playground's Share, with what it is in one sentence, the link and Copy; its refusals in words.
2. **The page** (PG-07.5): the shared view with the date, without History, saves or Open in editor; Open a copy; expired and unknown ids.
3. **The settings page** gets `snapshot_expiry` with its rules in words.
4. **The table cap** for a copy (PG-02.3).
5. **Tests**: `playground-snapshots.spec.ts` on the server build, axe, 360 px.

## Steps

1. `git pull` on `feat/snapshot-links`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-07.3, PG-07.5, PG-07.6, PG-05.3 and PG-02.3 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `/d/<id>` offers no snapshot link.
- Tick this part in README Status and rewrite README Handoff.
