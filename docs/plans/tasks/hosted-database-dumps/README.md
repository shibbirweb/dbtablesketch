# hosted-database-dumps SQL dumps from hosted databases import with the right dialect (DB-03)

Delivers DB-03.1, a Phase 1 criterion with no test: SQL dumps from Supabase, Neon and RDS (PostgreSQL) and PlanetScale and RDS (MySQL) import with the matching dialect, with fixtures in the test suite. The SQL importer already reads real `pg_dump` and `mysqldump` output of open source schemas (IM-05.5, `apps/web/src/lib/core/ts-core/import/real-dumps.test.ts`, fixtures in `import/sql/fixtures/real-dumps/`) and detects the dialect (DB-08, done in #540). Hosted providers add their own statements (extension schemas, row level security policies, grants to provider roles, definers, provider comments), which this plan lists, writes as fixtures and makes the importer accept or skip. Independent of the `schema-issues` and `performance-budgets` tasks running beside it (owner, 2026-12-11: "run 2 more independent features in worktree"). Not in this plan: other hosts, data rows, the Rust core's importer.

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue hosted-database-dumps part N from docs/plans/tasks/hosted-database-dumps/README.md.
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
| Worktree | `worktrees/hosted-database-dumps` (runs beside `schema-issues` and `performance-budgets`; independent, owner 2026-12-11) | 2026-12-11 |
| Branch | `feat/hosted-database-dumps` from `origin/develop` at `525debd`; every part pulls it first | 2026-12-11 |
| Commits | `<type>:[#52] summary` (DB-03 is #52) | 2026-12-11 |
| Pull request | #556 (draft; part 3 marks it ready) | 2026-12-11 |
| CI | every part | 2026-12-11 |
| Issues | #52; part sub-issues #550 to #552 (label `part`) under #52, in the Parts table | 2026-12-11 |
| Criteria | DB-03.1 in `docs/plans/acceptance/01-canvas-editor.md` | 2026-12-11 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/hosted-database-dumps`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Fixtures are written by us in the shape the providers' own documentation shows (D3): no dump copied from a provider's docs, blog or a customer, no data rows, no real hostnames, users or keys.
- A statement the diagram cannot hold is skipped and listed, never an import error; a new statement kind is a new entry in the importer's skip or parse tables, never a growing `if` chain (AGENTS.md, Architecture).
- Do not touch `ts-core/validation/` or the Issues panel (the `schema-issues` task changes them now).
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- Never run Playwright or the performance suite locally; CI runs them (AGENTS.md, Keep the laptop responsive).
- No em-dash characters in any file.

## Shared result files

| File | Written by | Holds |
|---|---|---|
| `dump-shapes.md` | part 1 writes, part 2 fills Result | One section per provider: how its schema dump is made (tool, flags), the statements it adds to a plain `pg_dump --schema-only` or `mysqldump --no-data` (with the documentation link), what the importer does with each today (parsed, skipped, error) and what part 2 must change; sources at the end, unverified facts marked (verify) |

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-dump-shapes.md` | opus | #550 | `dump-shapes.md`: each of the five providers' dump shape from its documentation, the extra statements, what the importer does with each today, and the list for part 2 |
| 2 | `part-02-fixtures-and-importer.md` | opus | #551 | Five fixtures in `import/sql/fixtures/hosted-dumps/` with a README, the importer accepting or skipping every extra statement, `hosted-dumps.test.ts` with a test per provider naming DB-03.1 (dialect detected, counts, skipped kinds) |
| 3 | `part-03-import-dialog-and-ready.md` | sonnet | #552 | An e2e test that a hosted dump opened in the import dialog shows its dialect and imports (real page), the CHANGELOG line, every check green, the pull request ready |

The parts run one at a time, in order: 2 follows part 1's `dump-shapes.md`, 3 follows part 2's fixtures.

## Status

- [x] Plan drafted 2026-12-11.
- [x] Part 1 Dump shapes (2026-12-11)
- [x] Part 2 Fixtures and importer (2026-12-11)
- [ ] Part 3 Import dialog and ready

## Decisions

- D1 (2026-12-11): every part commits and pushes to `feat/hosted-database-dumps`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync and the owner's standing merge-on-green permission.
- D2 (2026-12-11): parts 1 and 2 run on Opus, part 3 on Sonnet. Reason: reading provider docs and the importer's parsing need judgment; part 3 is a test from listed steps and the release steps.
- D3 (2026-12-11): the fixtures are written by us, modeled on each provider's documented dump commands and output, not taken from real accounts. Reason: the project has no accounts on these hosts, real dumps carry provider and customer details, and the real-dumps folder already covers plain tool output; each fixture's README says how it was made and which documentation it follows.
- D4 (2026-12-11, adviser, Q1 of `dump-shapes.md`): `ALTER DEFAULT PRIVILEGES`, `CREATE PUBLICATION` and `ALTER PUBLICATION` import quietly, as `GRANT`, `REVOKE` and `OWNER TO` do; `CREATE POLICY` stays listed as skipped. Reason: they say nothing about the schema, while a policy is part of it.
- D5 (2026-12-11, adviser, Q2 of `dump-shapes.md`): a reference to a table the dump leaves out (Supabase's `auth.users`) keeps its warning and names the schema when the statement wrote one; no placeholder table. Reason: the dump does not describe that table.

## Handoff

Each part replaces this section when it ends.

- Done: part 2, in `272aeda` (all 29 CI checks passed on it, CodeQL and performance too). Five fixtures written by us (D3) in `apps/web/src/lib/core/ts-core/import/sql/fixtures/hosted-dumps/` (`supabase.sql`, `neon.sql`, `rds-postgresql.sql`, `planetscale.sql`, `rds-mysql.sql`, each a different made-up app) with a `README.md` (provider, dialect, how it was made, documentation followed). `hosted-dumps.test.ts`: `describe.each` over the five, titles `DB-03.1 a <provider> schema dump imports as <PostgreSQL|MySQL>`; dialect detected, hand-counted stats, skipped kinds (view, trigger allowing `OR REPLACE`, function, procedure, policy) and expected warnings, no others. D4: `sessionSetup` makes `ALTER DEFAULT PRIVILEGES`, `CREATE PUBLICATION` and `ALTER PUBLICATION` quiet (test `IM-06.1 default privileges and publications are neither listed nor warned about`). D5: `requireTable` writes `schema.name` when the statement wrote a schema (test `DB-03.1 a reference to a table the dump leaves out names the schema it was written with`). `dump-shapes.md` Result filled for all five.
- Fixed from the Code section: the existing test at `import.test.ts:546` did not keep passing as the plan expected, since it writes `public.missing`; its expected message is now `refers to table public.missing` (D5 as written).
- Left: part 3 (the e2e for the import dialog, the CHANGELOG line, the pull request ready).
- Decisions: none new.
- Files: the fixtures folder, `ts-core/import/hosted-dumps.test.ts`, `ts-core/import/import.test.ts`, `ts-core/import/sql/statement-kinds.ts`, `ts-core/import/sql/sql-schema-builder.ts`, `dump-shapes.md`, this README.
- Open questions: none.
