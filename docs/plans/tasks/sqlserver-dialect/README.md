# sqlserver-dialect SQL Server as a diagram dialect (#856)

A diagram can be for SQL Server, as it can for MySQL, MariaDB, PostgreSQL and SQLite: its own types, conversions to and from the others, scripts read in, SQL written out and run on a real server, and SQL Server in every place that offers a database. It covers DB-15.1 to DB-15.9 in `docs/plans/acceptance/01-canvas-editor.md`.

Identity's seed and increment (CO-07) and the schema field (DB-09) are tasks of their own; an import keeps both in the document already.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue sqlserver-dialect part N from docs/plans/tasks/sqlserver-dialect/README.md.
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
| Worktree | `worktrees/sqlserver-dialect` | 2026-12-23 |
| Branch | `feat/sqlserver-dialect` from `origin/develop` at `0958c380`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#856] summary` | 2026-12-23 |
| Pull request | #913 (draft; part 5 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #856 (DB-15); part sub-issues #914 to #918 under it (label `part`) | 2026-12-23 |
| Criteria | DB-15.1 to DB-15.9 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |
| Documentation | Microsoft's Data types (Transact-SQL), last updated 2026-09-21, read 2026-12-23 | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/sqlserver-dialect`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, an apt 403 while installing Playwright, a server test whose port is already in use. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/import-into-diagram` (`import/` outside `import/sql/`, the paste, `import-dialog.svelte`, `editor-messages.ts`). Stay out of those files. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- What is said about SQL Server comes from Microsoft's documentation or from a run on the server, never from memory; mark the rest (verify) in Handoff.
- SQL Server is a new entry in each registry, never a new branch on the dialect's name.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Budgets (gzip): `core.wasm` 400,000, `import.wasm` 820,000, both 1,220,000, first load 210,000 with about 3,000 left. Never raise one; write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/sqlserver-dialect/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-types.md` | opus | #914 | SQL Server's type catalog and functions in both cores (DB-15.2, DB-15.3 in the core) |
| 2 | `part-02-conversions-and-cascades.md` | opus | #915 | `dialect.change` to and from SQL Server, and the rule for two cascading paths (DB-15.9, DB-15.8) |
| 3 | `part-03-detection-and-import.md` | opus | #916 | Scripts of SQL Server and Azure SQL detected and imported (DB-15.4 to DB-15.6) |
| 4 | `part-04-sql-writer-on-sql-server.md` | opus | #917 | SQL Server's SQL writer, run on a server in the CI `sql` job; the SQL export without what MySQL and MariaDB refuse (DB-15.7) |
| 5 | `part-05-sql-server-in-the-app.md` | opus | #918 | SQL Server in every dialect choice, its column templates (DB-15.1, DB-15.3 on screen), CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Types (2026-12-23)
- [ ] Part 2 Conversions and cascades
- [ ] Part 3 Detection and import
- [ ] Part 4 SQL writer on SQL Server
- [ ] Part 5 SQL Server in the app

## Decisions

- D1 (2026-12-23, adviser): the plan follows `archive/sqlite-dialect/`. Reason: the same places change, and its split worked.
- D2 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/sqlserver-dialect`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-23, adviser): `cursor` and `table` are not in the catalog. Reason: they are types of variables, not of columns.
- D4 (2026-12-23, adviser): `json` and `vector` are in the catalog as search only types that name SQL Server 2025, and conversions to SQL Server use `nvarchar(max)` for JSON. Reason: the documentation lists them, but the server of DB-15.7 is 2022, which has neither.
- D5 (2026-12-23, adviser): the container of part 4 waits for the owner. Reason: starting it accepts Microsoft's license terms (`ACCEPT_EULA=Y`), which is the owner's to accept. Parts 1 to 3 do not need it.
- D6 (2026-12-23, adviser): part 4 also takes `enum()` without values and `SET NULL` on a column that is never null out of the MySQL and MariaDB export. Reason: both refuse them (`archive/laravel-migrations/`, D25 and D26), and it is the same writer.
- D7 (2026-12-23, adviser): text goes to SQL Server as `nvarchar`, not `varchar`. Reason: the other databases hold every language in `varchar`; SQL Server's holds one code page and counts bytes. The owner may change it.
- D8 (2026-12-23, adviser): the current time becomes `sysdatetime()`, and `sysdatetimeoffset()` on a column with a time zone. Reason: DB-15.9 names the first, and only the second keeps the zone.
- D9 (2026-12-23, adviser): the rule for two cascading paths is an error, for SQL Server only. Reason: the server refuses the table (DB-15.8); the others take it.

## Handoff

- Done: part 1. `sqlserver-types.ts` and `sqlserver_types.rs` hold 34 types and 9 default functions, equal through `fixtures/catalog/sqlserver.json`. Tests named DB-15.2 and DB-15.3 are in both cores. Local checks passed: vitest, `bun run check`, `cargo test` and clippy of the core.
- How `max` is said: a type parameter has a new optional field `words` (`["max"]` on the length of `nvarchar`, `varchar` and `varbinary`), left out when empty, so the other four catalogs did not change. The document stores `["max"]`, lower case.
- Every dialect has a catalog now, so `hasTypeCatalog` and `has_type_catalog` are gone and `unknown_type` runs for all. `fixtures/issues/sqlserver.issues.json` gained the `citext` issue for that reason.
- For part 2: `bit` has the family boolean, `uniqueidentifier` uuid, `rowversion` binary (`timestamp` is its alias in SQL Server, a counter and not a time), `money` decimal, `xml` other. `nvarchar(max)` is `nvarchar` with the param `"max"`, family string; the family text has only the old `text` and `ntext`, so text must be mapped to `nvarchar(max)` by name.
- For parts 3 and 5: the word is not brought to lower case anywhere yet. `parseTypeText` (`tables-panel/column-type-text.ts`), the DBML reader (`dbml/type_text.rs`) and the SQL import keep `MAX` as typed; use the catalog's `words`.
- For part 5, on screen: `columnTypeParamsProblem` (`canvas-ui/diagram-settings.ts`) refuses `max` as a length and `0` as a precision, which `datetime2(0)`, `time(0)` and `datetimeoffset(0)` need; `settingsColumnTypesOf` (`diagrams/diagram-settings-values.ts`) passes only the parameter names, not `words`; the settings dialog hides the params field for a type without default params (`float`, `time`, `datetime2`, `datetimeoffset`). `inferDefault` (`tables-panel/default-values.ts`) reads `1` on a `bit` column as text, since its family is boolean; `true` and `false` are booleans.
- Not in the catalog: the second parameter of `vector` (`float16`, a preview in SQL Server 2025). `vector` defaults to 1998, the most dimensions the documentation allows.
- Sizes (gzip): `core.wasm` 350,451, `import.wasm` 741,036, both 1,091,487. The first load was not measured locally; CI checks its budget.
- Building the modules locally needs the pinned `wasm-bindgen` on `PATH` (`~/prefetch/dbtablesketch/wasm-bindgen/`), then `bun run build:wasm` in `apps/web`; without them 23 test files fail.
- Left: parts 2 to 5. The adviser writes the Code sections of parts 2 to 5 just before each starts.
- Decisions: D1 to D9 (D7 to D9 are for part 2).
- Files: the two catalogs, `catalog-type.ts`, `catalog_type.rs`, both registries and `warning-rules`, their tests, the fixtures above, `06-data-model.md`.
- Open questions: may CI run Microsoft's SQL Server container (D5)? Asked by the adviser.
