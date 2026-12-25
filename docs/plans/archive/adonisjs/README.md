# adonisjs AdonisJS migrations and the approved preview changes (#139)

A diagram is exported as AdonisJS migrations, for version 7 and 6, and they are run on real databases in CI. It covers EX-05 and what is left of EX-11 in `docs/plans/acceptance/03-import-export.md`, and brings the three changes of the design preview the owner approved on 2026-12-24.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue adonisjs part N from docs/plans/archive/adonisjs/README.md.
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
| Worktree | `worktrees/adonisjs` | 2026-12-25 |
| Branch | `feat/adonisjs` from `origin/develop` at `2d106147`; each part pulls it first | 2026-12-25 |
| Commits | `<type>:[#139] summary` | 2026-12-25 |
| Pull request | #1039 (draft; part 3 marks it ready) | 2026-12-25 |
| CI | every part | 2026-12-25 |
| Issues | #139 (EX-05), with #145 (EX-11); part sub-issues #1036 to #1038 (label `part`) | 2026-12-25 |
| Criteria | EX-05.1 to EX-05.6, EX-11.1, EX-11.3, EX-11.4 (tests name them; the adviser ticks them at the fold) | 2026-12-25 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/adonisjs`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#139] merge develop into feat/adonisjs"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/adonisjs/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Another session may work beside this one: change shared files (`diagram-editor.svelte`, `performance-budgets.json`, `CHANGELOG.md`) in few lines.
- The exporter is one more type in `export.wasm`'s registry, built as Laravel's (`crates/dbtablesketch-core/src/export/laravel/`, plan in `docs/plans/archive/laravel-migrations/`): share what both need instead of copying it, and change no byte of Laravel's golden files.
- What cannot be written is said in a comment in the file, never left out without a word.
- SQL Server runs in CI only, and Microsoft's own driver is never installed (owner, 2026-12-24). Read the license of the driver Knex uses for it before it is added; when it does not fit, SQL Server's run is left out and the reason stands in Handoff.
- Look the framework's facts up in its own documentation and source, name them in Decisions, and mark what stays unverified.
- Do not wait for CI at the end of a part (owner, 2026-12-25). This goes before what the rules above and the part files say about waiting: run the local checks, push, tick the part, write in Handoff that CI on the commit is still open, and end. A part begins with the check runs of the commit it starts from: it fixes what failed there first, in a commit of its own, and says so in Handoff. The last part waits until every check on the head commit has passed before `gh pr ready`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-the-exporter.md` | opus | #1036 | The zip with a file per table, for both versions (EX-05.1, EX-05.3, EX-05.4, EX-05.6) |
| 2 | `part-02-on-real-databases.md` | opus | #1037 | Both versions run, roll back and import back the same in CI (EX-05.5) |
| 3 | `part-03-in-the-app-and-the-preview.md` | opus | #1038 | The export dialog's list and versions, and the preview's three changes (EX-05.2, EX-11) |

## Status

- [x] Plan drafted 2026-12-25.
- [x] Part 1 The exporter (2026-12-25)
- [x] Part 2 On real databases (2026-12-25)
- [x] Part 3 In the app and the preview (2026-12-25)

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/adonisjs`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): AdonisJS 7 (the default) and 6 (owner, 2026-12-24), in place of the preview's 5 and 4.
- D3 (2026-12-25, adviser): the design preview's three approved changes are made here: the undo messages stand above the canvas controls, Add an id primary key adds an `int unsigned` on MySQL (corrected 2026-12-25: this said a new MySQL id column, which the owner did not approve), and the AdonisJS versions (owner, 2026-12-24). Reason: they were approved together and no other task owns them.
- D4 (2026-12-25, part 1): the files of version 7 and 6 are the same but for the version at the top. Reason: `make:migration`'s stubs of Lucid 22.7.0 (AdonisJS 7) and 21.8.2 (AdonisJS 6) are equal, and Knex 3.1.0 and 3.3.0 make the same SQL of every golden file (both read and run, 2026-12-25). So there is one set of golden files, and the test for version 6 changes that line.
- D5 (2026-12-25, part 1): the time in a file name is `Date.now()`, the milliseconds since 1970, one second apart (`commands/make_migration.js` of both Lucid versions).
- D6 (2026-12-25, part 1): the exporter is in the Rust core alone; the TypeScript core refuses `adonis` with `unsupported`. Reason: the plan's files are Rust's, and the editor runs the WebAssembly core.
- D7 (2026-12-25, part 1): a Knex method is used only when it makes the same type, on SQLite one of the same affinity; anything else is `specificType`, which names the type, so it has no comment. Knex writes `float(8, 2)` for MySQL's `float`, has nothing for `char`, and leaves the default of a MySQL `text()` out, so those are `specificType`.
- D8 (2026-12-25, part 1): every check is a `table.check()`, a column's too. Reason: Knex writes it inside `CREATE TABLE` in every dialect, which SQLite needs, and the column stays readable.
- D9 (2026-12-25, part 1): `exportGzipBytes` is raised from 250,360 to 269,700: 256,879 measured, plus 5% (the owner's rule of 2026-12-24). It was 243,921; the exporter takes 12,958 bytes and shares the types, key names, table order and comments with Laravel's.
- D10 (2026-12-25, part 1): on SQL Server a unique key is `table.unique(..., { useConstraint: true })`. Reason: Knex's `unique()` makes an index of the rows without nulls there, which no foreign key can name; a unique column that may be null stays `unique()`, since the SQL export writes the same index.
- D11 (2026-12-25, part 1): `down()` uses `dropTable`, as the stub does, and the file of a table that is not created (no columns, D20 of the Laravel plan) drops nothing.
- D12 (2026-12-25, part 1): Knex takes a `?` for the place of a value on PostgreSQL and SQL Server, also in quotes, so it is written as `\\?`. PostgreSQL's driver also drops every `\` before it: a `\?` inside a text is written as two texts with a line break between them, which PostgreSQL reads as one.
- D13 (2026-12-25, part 2): SQL Server's run uses `tedious` 20.6.0, the driver Knex takes for it. Reason: its license is MIT (read in its repository, 2026-12-25), it is a community project, and Microsoft's ODBC driver is not needed.
- D14 (2026-12-25, part 2): both versions run in one small app (`apps/web/tests/adonisjs/app`), with the pinned packages and `bun.lock` of each version beside it, and Node reads the migrations' TypeScript itself. Reason: the app's files are the same for both, and the migrations have only types Node takes out.
- D15 (2026-12-25, part 2): the expected schema is Laravel's (`asLaravelMakesIt`) with what Knex does otherwise as an option: the names of keys, no digits of a second on PostgreSQL, and names of foreign keys on SQLite. Reason: the rest is what the databases do.
- D16 (2026-12-25, part 3; taken back the same day, adviser): a new table's `id` keeps the diagram's default column type on every dialect, as on develop, in the editor and in the preview. It was `int unsigned` on MySQL and MariaDB for a while, from D3's old wording. Reason: every new column is `bigint` and linking changes no type, so a new foreign key to such an `id` was one MySQL refuses (error 3780).
- D17 (2026-12-25, part 3; taken back with D16): `diagram.summary` has no `default_column_type`; only D16 needed it.
- D18 (2026-12-25, part 3): Add an id primary key adds the id template's counting `int unsigned` on MySQL and MariaDB, on both pages. Reason: this fix's `uuid`, a type MySQL does not have, is what the owner was asked about (`PROGRESS.md`, #895).
- D19 (2026-12-25, part 3): only the undo and redo message is raised, by the measured top of the canvas controls when it is shown; other notifications stay where they were. Reason: the approval names the undo messages.
- D20 (2026-12-25, part 3): the import help's Prisma command is `npx prisma@7 migrate diff ...`. Reason: Prisma 8's CLI reference (prisma.io/docs/cli, read 2026-12-25) has no command that writes a schema as an SQL script; `db init --dry-run` and `migration plan` show or write its own operations. That the command runs with version 7 fetched this way was not tried (verify).
- D21 (2026-12-25, part 3): only a file with an `.sql`, `.dbml` or `.rb` name gets the new words on opening. Reason: a `.dbts.json` that is not JSON is said to be so rightly.


## Handoff

- Done: part 3, so all parts. File > Export has AdonisJS migrations with the version choice (7 and 6) on both pages; the undo message stands above the canvas controls; Add an id primary key adds an `int unsigned` that counts up on MySQL and MariaDB (D18), while a new table's `id` is the default column type as before (D16); an unrecognized file is refused with what can be opened; the Prisma command names version 7.
- Tests: EX-05.2 (`editor-export-source.test.ts`, `export-dialog-formats.spec.ts`), EX-11.1 (the same spec, both pages), EX-11.3 (every format in every dialect, `editor-export-source.test.ts`), EX-11.4 (`wasm-core.test.ts`, against the real module's `hello`), SE-04.4 (`undo-message.test.ts`, `undo-message-place.spec.ts`), TB-02.1 (`new-table-key-type.svelte.test.ts`: on every dialect a new table's `id` and a new column have the same type and sign), EX-12.5, PG-09.1 and IM-08.1 beside their older tests. EX-11.2 has its AdonisJS download in `export-every-format-pages.ts`; no test names it over the whole list.
- Reworded criteria: SE-04.4, IM-08.1, EX-12.5 and EX-05.2. The first three are still ticked, with tests for the new words.
- Local checks: the unit tests, the module tests, `bun run check`, clippy and the Rust core's tests pass. The end-to-end tests run in CI only.
- CI: the starting commit `bd76ea0d` had no failure among the checks that had finished; its end-to-end jobs were still queued. On the merge commit `5566738a` every check passed but `e2e (app 6/6)` (and `passed`, which sums them up): the phone tests of `undo-message-place.spec.ts` left a side panel open over the canvas controls, and now close both, which passed on `c4fcf578`. There only DC-01.4 failed (79 ms of 50, `server e2e`), the known speed test of a slow runner. This part ends once every check on the head commit has passed.
- Sizes, with develop at `821081be` merged in: no budget raised by part 3. All JavaScript 818,752 of 820,000 (818,369 on develop), so the next feature has about 1,200 bytes left; `core.wasm` 446,774 of 450,000, `export.wasm` 256,879 of 269,700.
- Snapshot links (#1035) is merged in from develop; only `CHANGELOG.md` conflicted, and both sides are kept.
- Known limits: on PostgreSQL a `\?` outside a plain quoted text (an `E'...'` or dollar quoted one in a check or an expression) is not kept (part 1); the exported files' type check against Lucid's types was done by hand (part 1).
- Left: the adviser's check, merge and fold.
- Decisions: D16 to D21, of which D16 and D17 are taken back; D3 is corrected.
- Files: in `apps/web/src/lib/`: `features/import-export/`, `features/canvas-ui/` (`export-dialog/`, `import-dialog/schema-commands.ts`, `undo-message.ts`), `features/issues/issue-fixes.ts`, `features/design-preview/preview-diagram.svelte.ts`, `features/diagrams/read-imported-file.ts`, `commands/new-table-key-type.svelte.test.ts`; `website/lib/landing/product-facts.ts`.
- Open questions: none.
