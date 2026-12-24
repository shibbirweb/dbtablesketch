# Part 5: The table cap

## Goal

An admin can cap the tables of a playground diagram, and the pull request is ready (PG-02).

## Read first

1. This plan's README and part 4's Handoff.
2. PG-02 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- Tables are added by `table.add`, `table.duplicate`, `objects.paste`, `import.apply`, `patch.apply` and `open`; the core knows the number of tables after each.
- A cap is a setting of an instance, off by default: the static build and server diagrams never have one (AGENTS.md).

## Code

Files: `crates/dbtablesketch-server/src/features/` (`instance/`, `playground/`), a migration for each database, `routes/settings/instance/`, `apps/web/src/lib/state/core-session.svelte.ts`, `features/diagrams/`, `CHANGELOG.md`; the core only when the check cannot be made before the change.

1. **The setting** `playground_table_cap`: null or a whole number from 1 to 10000, 422 with the field's error otherwise; `GET /api/playground` answers it.
2. **One place that checks**: before a change is sent to the core, by the tables it would add; the change is refused whole, with the message of PG-02.2 and Save to account in it. Undo and redo are never refused.
3. **Opening** (PG-02.3): a file, a link and a tools page's text with more tables than the cap open nothing and say so. A diagram already kept in this browser with more tables still opens, and takes no more.
4. **Without a cap** nothing is counted (PG-02.4), and a diagram in an account has none.
5. **CHANGELOG** for the whole task: the playground, its setting, Save to account, the cap.
6. **Tests**: Rust for the setting on both databases; `playground-table-cap.spec.ts` for each way to add a table, each way to open, 500 tables without a cap.

## Steps

1. `git pull` on `feat/playground`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- PG-02.1, PG-02.2 and PG-02.4 have tests, and PG-02.3 but for `POST /api/snapshots`.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
