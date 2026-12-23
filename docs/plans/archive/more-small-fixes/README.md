# more-small-fixes Small fixes after the imports and SQL Server (#926)

Faults found while building other tasks: a default that casts to an enum keeps the enum's old name when an import renames it, the server's binary tests now and then find their port in use, WS-02.3 failed once with the page not scrolled, SQLite's export writes a table without columns, and a default's cast outlives its enum's schema or database.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue more-small-fixes part N from docs/plans/tasks/more-small-fixes/README.md.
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
| Worktree | `worktrees/more-small-fixes` | 2026-12-23 |
| Branch | `fix/more-small-fixes` from `origin/develop` at `347676a6`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#926] summary` | 2026-12-23 |
| Pull request | #930 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #926; part sub-issues #927 to #929 and #931 (label `part`) | 2026-12-23 |
| Criteria | none new; IM-11.2, SV-01.1, WS-02.3 and EX-02.2 keep their tests | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `fix/more-small-fixes`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4 (dropped frames at 15% zoom, once on `e6c6de53`), an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/laravel-blueprint` (`export/blueprint/`, `export/laravel/`, new files in `fixtures/export-files/`). Read those, do not change them. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together, with the same result on the shared fixtures. Rust tests carry `// AC: <id>` directly above the test function.
- The design preview is not changed.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/more-small-fixes/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-defaults-that-name-a-renamed-enum.md` | opus | #927 | A default's cast follows its enum's new name, in both cores |
| 2 | `part-02-two-tests-that-fail-now-and-then.md` | opus | #928 | The binary tests start on another port when theirs is taken; WS-02.3's cause found and fixed |
| 3 | `part-03-tables-without-columns-on-sqlite.md` | opus | #929 | SQLite's export leaves such a table out with a line |
| 4 | `part-04-casts-without-their-enum.md` | opus | #931 | A default's cast follows a schema's change and goes when the enum does, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Defaults that name a renamed enum
- [x] Part 2 Two tests that fail now and then
- [x] Part 3 Tables without columns on SQLite
- [x] Part 4 Casts without their enum

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `fix/more-small-fixes`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): only the cast at the end of a default is rewritten, on a column whose type is the renamed enum. Reason: that is what databases write; anything deeper in an expression is a person's text, and guessing in it could change its meaning.
- D3 (2026-12-23, adviser): part 3 starts after SQL Server (#913) is merged. Reason: that branch has the rule for the other databases and changes the same writer.
- D4 (2026-12-23, part 1): a cast without a schema takes the new schema when its enum had none and gets one, since the bare name was the whole name; when the enum had a schema, a bare cast stays bare (it was found on the search path). `public.` counts as the schema of an enum without one. A bare name is read in lower case and a quoted one as it is, as PostgreSQL does, so `'x'::Order_Status` does not name an enum called `Order_Status`. Reason: the exported SQL has to name a type that exists.
- D5 (2026-12-23, adviser): part 4 is added for the two faults part 1 found and left, and runs last. Reason: both write SQL that names a type that does not exist; the conversions it changes are also changed by SQL Server (#913, D3).
- D6 (2026-12-23, part 4): a longer default that still casts to the enum is listed as a column without an exact match, with ` default <expression>` after both its old and its new type. Reason: the report has only the two types, which already carry `unsigned` and `auto_increment` the same way, and with it on both sides the line shows that the default was kept.

## Handoff

- Done: parts 1 to 4; the plan is finished.
  - Part 4: deleting a schema (`schema.delete`, `objects.delete`) keeps its enums and moves them to the default schema, so their casts lose the schema's name; renaming one (`schema.update`) writes the new name. Both are in the change's own undo step, through part 1's function (`renameEnumInDefaults`, `rename_enum_in_defaults`, which `enum.update` now uses too).
  - When a named enum becomes values or a check, `'pending'::core.order_status` becomes the text `pending` (`kind: "string"`), with `''` read as one quote. An array's default, `NULL::order_status`, `E'...'` and any longer expression are kept and listed (D6). A cast to another type is kept and not listed.
  - The exported SQL of a converted diagram has no `::` in MySQL, MariaDB, SQLite and SQL Server; a test in each core checks it.
- Left: nothing in the plan; the adviser checks part 4, merges #930 and folds.
- Decisions: D1 to D6; D6 is new.
- Files: `apps/web/src/lib/core/ts-core/` (`operations/enum-casts.ts` and its test, `operations/schema-operations.ts`, `operations/delete-objects.ts`, `dialect-conversion/change-dialect.ts`, `dialect-conversion/change-dialect-enum-defaults.test.ts`, `import/our-files.test.ts`), `crates/dbtablesketch-core/src/` (`operations/enum_casts.rs`, `operations/enum_casts_tests.rs`, `operations/schema_operations.rs`, `operations/delete_objects.rs`, `operations/mod.rs`, `dialect_conversion/change_dialect.rs`, `dialect_conversion/enum_defaults_tests.rs`, `import/our_files_tests.rs`), `packages/core-protocol/fixtures/import-our-files/cases.json`, `CHANGELOG.md`.
- The shared import cases now also say a text default (`default the text pending`), which they left out before; that is why lines of other cases changed (`customers.name`). `fixtures/dialect-conversion/` is unchanged: its rows hold a default without its column's enum.
- Open questions: none. By D2 and D4, a column that is not of the enum's type (`label text DEFAULT 'new'::order_status`) and a bare name in capitals for an enum named with capitals keep their cast in a conversion, unlisted.
