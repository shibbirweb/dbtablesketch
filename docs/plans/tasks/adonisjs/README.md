# adonisjs AdonisJS migrations and the approved preview changes (#139)

A diagram is exported as AdonisJS migrations, for version 7 and 6, and they are run on real databases in CI. It covers EX-05 and what is left of EX-11 in `docs/plans/acceptance/03-import-export.md`, and brings the three changes of the design preview the owner approved on 2026-12-24.

The work is three parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue adonisjs part N from docs/plans/tasks/adonisjs/README.md.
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
- [ ] Part 3 In the app and the preview

## Decisions

- D1 (2026-12-25, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/adonisjs`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-25, adviser): AdonisJS 7 (the default) and 6 (owner, 2026-12-24), in place of the preview's 5 and 4.
- D3 (2026-12-25, adviser): the design preview's three approved changes are made here: the undo messages stand above the canvas controls, a new MySQL id column is `int unsigned`, and the AdonisJS versions (owner, 2026-12-24). Reason: they were approved together and no other task owns them.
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

## Handoff

- Done: parts 1 and 2. The golden files of all five dialects run with `node ace migration:run` in an AdonisJS 7 and an AdonisJS 6 app, make the schema of their diagram and roll back with `migration:rollback --batch=0` (EX-05.5). No database refused anything, so the exporter and its golden files did not change.
- Checked in CI on `e3e7528a`: the six `sql` jobs passed (MySQL 8.4, MariaDB 12.3, PostgreSQL 15 and 19, SQLite 3, SQL Server 2022), and their logs show the 26 tests ran, none skipped. The new steps take 6 to 21 seconds of a job. No new CI job, so `sync-required-checks.ts` is not needed.
- CI: the other checks of `e3e7528a` were still open when part 2 ended, and its last commit (docs only) starts them again. Part 3 reads the check runs of the commit it starts from first.
- Local checks: Prettier and ESLint on the changed folders and the export's unit tests pass. The app's type check and four build tests in `scripts/` fail in this worktree only because the WebAssembly modules are not built here (`bun run build:wasm` in `apps/web`); the type check has no other error. No Rust changed.
- How it works: `apps/web/tests/adonisjs/README.md`. The test copies `app/` to a temporary folder, links the packages of `v7/` or `v6/` and puts the exported files in. The database helpers and the expected schema are shared with Laravel's test, whose behavior did not change.
- Not in a test: the type check of the exported files against Lucid's types, done by hand in part 1 (Node takes the types out without checking them).
- Known limit from part 1: on PostgreSQL a `\?` outside a plain quoted text (an `E'...'` or dollar quoted one in a check or an expression) is not kept.
- For part 3: the format's name in the core is `adonis`; the dialog's option has to send `adonis_version`, `"v7"` (default) or `"v6"`. `CHANGELOG.md` has no line yet, since nobody can choose the format before part 3.
- Checked by the adviser on Part 2 checked by the adviser from its files, commits, Handoff and the sql jobs it names (2026-12-25); its diff is reviewed while part 3 runs.
- Left: part 3.
- Decisions: D13 to D15 from part 2.
- Files: `apps/web/tests/adonisjs/`, `apps/web/tsconfig.json`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, and in `apps/web/src/lib/core/ts-core/export/`: `adonisjs-on-databases.test.ts`, `adonisjs/adonisjs-app-under-test.ts`, `laravel-on-databases.test.ts`, `laravel/` (`as-laravel-makes-it.ts`, `laravel-keys.ts`, `laravel-app-under-test.ts`, `sqlserver-schema.ts`).
- Open questions: none.
