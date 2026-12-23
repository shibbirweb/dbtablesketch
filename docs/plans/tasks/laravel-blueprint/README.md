# laravel-blueprint Laravel Blueprint's draft.yaml (#138)

File > Export downloads a `draft.yaml` for Laravel Blueprint: one model per table with its columns, keys, indexes and relationships, and comments that name what a draft cannot say. It covers EX-04.1 to EX-04.6 in `docs/plans/acceptance/03-import-export.md`.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue laravel-blueprint part N from docs/plans/tasks/laravel-blueprint/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/laravel-blueprint` | 2026-12-23 |
| Branch | `feat/laravel-blueprint` from `origin/develop` at `503cfe98`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#138] summary` | 2026-12-23 |
| Pull request | #937 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #138 (EX-04); part sub-issues #933 to #936 (label `part`) | 2026-12-23 |
| Criteria | EX-04.1 to EX-04.6 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |
| Blueprint's source | `~/prefetch/dbtablesketch/laravel-blueprint/source/`, the `v2.x` branch; the newest release is 2.13.0 (2025-11-13, MIT, `illuminate/*` 12 or newer). The branch has more than the release (D6): the release is in `probe/vendor/laravel-shift/blueprint/` next to it | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/laravel-blueprint`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, WS-02.3, an apt 403 while installing Playwright, a server test whose port is already in use. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/more-small-fixes` (enum casts, `refused-by-database`, SQLite's dialect of the SQL writer, the dialect conversions). Read those, do not change them. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- What a word in the draft makes is read in Blueprint's source, and what a method makes in Laravel's (`~/prefetch/dbtablesketch/laravel-migrations/laravel-source/`), never from memory.
- The exporter stands behind the `framework-exports` feature, so it is in `import.wasm` and not in `core.wasm`.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Budgets (gzip): `core.wasm` 400,000 (391,947 on `develop`), `import.wasm` 820,000 (794,284), both 1,220,000 (1,186,231). Never raise one. Stop as blocked above 819,500 for `import.wasm` (D14), and write the sizes in Handoff after every part that changes Rust.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/laravel-blueprint/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-models-and-columns.md` | opus | #933 | `draft.yaml` with a model per table and its columns, in both cores (EX-04.1, EX-04.2) |
| 2 | `part-02-keys-relationships-and-the-comments.md` | opus | #934 | Foreign keys, relationships, indexes, scope, the comments, golden files (EX-04.3, EX-04.4, EX-04.6) |
| 3 | `part-03-built-and-migrated-in-laravel.md` | opus | #935 | CI builds each golden file with Blueprint and migrates it (EX-04.5) |
| 4 | `part-04-blueprint-in-the-dialog.md` | sonnet | #936 | The format downloads in the editor, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Models and columns (2026-12-23)
- [x] Part 2 Keys, relationships and the comments (2026-12-23)
- [x] Part 3 Built and migrated in Laravel (2026-12-23)
- [x] Part 4 Blueprint in the dialog (2026-12-23)

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/laravel-blueprint`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): "each dialect" is MySQL, MariaDB, PostgreSQL and SQLite; a SQL Server diagram cannot be exported to Blueprint yet, as it cannot to Laravel migrations. Reason: neither can be run without the server, which waits for the owner; both come in one task (EX-03.4).
- D3 (2026-12-23, adviser): `meta: table` is written whenever our own plural of the model's name is not exactly the table's name, or we are not sure of it. Reason: a needless line is harmless, a missing one makes another table.
- D4 (2026-12-23, adviser): the models stand in the order of their foreign keys, referenced tables first. Reason: Blueprint makes its migrations in the draft's order, and the databases refuse a key to a table that is not there.
- D5 (2026-12-23, adviser): a `belongsTo` entry is written only when the foreign key's column ends with `_id`; for another name Blueprint makes the relationship itself from the column's `foreign:`. Reason: Blueprint looks for `<name>_id` for each entry and adds that column when it is missing.
- D6 (2026-12-23, part 1): the drafts are written for the release 2.13.0, which part 3 pins, not for the `v2.x` branch. In the release `unsigned` on a `decimal` calls `unsignedDecimal()`, which Laravel 13 does not have, so the column is written without it and named as an omission; and `timestamps` takes no precision. Reason: people install the release.
- D7 (2026-12-23, part 1): `timestamps` is left to Blueprint only when both columns are what it makes. On PostgreSQL that is `timestamp(0)`, so a plain `timestamp` or a `timestamptz` pair gets `timestamps: false` and stands as its columns. Where Blueprint makes them they come last in the table. Reason: the columns stay the diagram's.
- D8 (2026-12-23, part 1): an enum PostgreSQL has as a type, and one SQLite has as a text with a check, is Blueprint's `enum`, which Laravel makes a text with a check on the same values there. On PostgreSQL the lost type is an omission. Reason: the values are kept.
- D9 (2026-12-23, adviser): the line this plan stops at for `import.wasm` moves from 812,000 to 818,000. Reason: it was the adviser's, to notice early; the budget of 820,000, which the owner approved, stays.
- D10 (2026-12-23, part 2): on SQLite the keys of a cycle stay, against D4's rule for the others. Reason: SQLite takes a key to a table that is not there yet, and its migrations ran on the laptop.
- D11 (2026-12-23, part 2): a key with `SET DEFAULT` stays without that action, with a comment. Reason: the same is done with a `SET NULL` the database refuses.
- D12 (2026-12-23, part 2): a `uuid` column whose key cannot be made is written `uuid:User`, without `foreign:`. Reason: Blueprint then makes the right `belongsTo` and no key, so both models keep the relationship.
- D13 (2026-12-23, part 2): an index of a method a btree cannot stand for (gin, gist and the like) is left out; a hash or brin one stays without its method. Reason: a btree of a large `jsonb` refuses rows, and `json` has none.
- D14 (2026-12-23, adviser): the line this plan stops at for `import.wasm` is 819,500 for the fixes of part 3. Reason: only what a database or Blueprint refuses may still add Rust; the budget of 820,000 stays, and the next format needs a module of its own.
- D15 (2026-12-23, part 3): two differences have no comment and `as-blueprint-makes-it.ts` names them: SQLite's `boolean` is Laravel's `tinyint(1)`, and PostgreSQL's `now()` is `CURRENT_TIMESTAMP`. Reason: they mean the same, so a comment would tell the user nothing.

## Handoff

- Done: part 4, the last one. File > Export > Laravel Blueprint downloads `draft.yaml` in the editor (`coreWrittenFormats`), with a Vitest test (EX-04.1), `export-blueprint.spec.ts` (EX-04.1, EX-04.6, CI only), the website's export formats and the CHANGELOG line. No Rust changed. The pull request is marked ready once CI on the head commit passes.
- Left: nothing for a part. The adviser merges, ticks EX-04.1 to EX-04.6 and folds the plan.

From part 3:

- Done: part 3. The `sql` job has one more step, `Exported Laravel Blueprint drafts build and migrate on <database>`: `blueprint-on-databases.test.ts` builds each golden file with `php artisan blueprint:build --only=migrations,models` (Blueprint 2.13.0, pinned next to Laravel in `apps/web/tests/laravel`), reads each model with `php -l`, migrates, and compares the schema that was made with the diagram (EX-04.5).
- All ten golden files pass on MySQL 8.4, MariaDB 12.3, PostgreSQL 15 and 19, and SQLite, and neither Blueprint nor a database refused anything: the exporter and the golden files are as part 2 left them, and no Rust changed.
- The test reads what may differ from the draft's own comments (`as-blueprint-makes-it.ts`), and compares keys and indexes too, without their names. A comment it does not know, or that names nothing of the diagram, fails it: a new or reworded comment of the exporter needs a line there. The two differences without a comment are in D15.
- Tried once: with a column renamed in the online shop's four golden files (`afd4261b`, taken back in the next commit), the new step failed on each database.
- `laravel-on-databases.test.ts` does what it did; what both tests need is now in `laravel/laravel-app-under-test.ts`.
- Left: part 4. The adviser ticks EX-04.5 at the fold.
- For part 4, and for the pull request's description, what Blueprint does by itself and a draft cannot stop:
  - A `uuid` column `x_id` without a key gets `x()` with `belongsTo(X::class)`, also when there is no model `X`. So with a scope, `user_id` of `orders` names `User`, which is not in the draft (EX-04.6: the draft itself has it in neither model). The same goes for `actor_id` and `entity_id` of the shop.
  - Laravel finds a relationship's column by the names of the method or the model. Where that is another column, a comment gives the call the model needs. CI does not call the relationships.
  - The factory takes the model from the key's table name. For `classes` that is `Class`, which PHP cannot read; the comment names `TableClass`. CI builds no factories.
  - Known gap, found once in part 2's random drafts: with a key on `author` and another on `author_id` to a column that is not `id`, Blueprint makes only the first `belongsTo`, and no comment says so.
  - Keys of a cycle are left out on MySQL and MariaDB (D4), though Blueprint turns the key checks off there, so they may work; a later change could keep them.
- Sizes (gzip), unchanged since part 2: `core.wasm` 391,985, `import.wasm` 817,138, both 1,209,123; 2,362 are left before the 819,500 this plan stops at (D14).
- Decisions: D15.
- Files: `blueprint-on-databases.test.ts`, `blueprint/as-blueprint-makes-it.ts` and `laravel/laravel-app-under-test.ts` in `ts-core/export/`, `apps/web/tests/laravel/`, `.github/workflows/ci.yml`.
- Open questions: none.
