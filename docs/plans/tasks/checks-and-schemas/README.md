# checks-and-schemas Checks and schemas (#234)

Two things the diagram file holds and nobody can edit yet: CHECK constraints, on a column and on a table, and the schemas tables live in on PostgreSQL and SQL Server. It covers CO-20 and DB-09 in `docs/plans/acceptance/01-canvas-editor.md`.

Import, storage and export know both already; this task adds the rules, the editing and the display.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue checks-and-schemas part N from docs/plans/tasks/checks-and-schemas/README.md.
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
| Worktree | `worktrees/checks-and-schemas` | 2026-12-24 |
| Branch | `feat/checks-and-schemas` from `origin/develop` at `885474c0`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#234] summary` | 2026-12-24 |
| Pull request | #994 (draft; part 4 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #234 (CO-20), with #235 (DB-09); part sub-issues #990 to #993 (label `part`) | 2026-12-24 |
| Criteria | CO-20.1 to CO-20.7, DB-09.1 to DB-09.7 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/checks-and-schemas`, push only to it, after every commit. Never merge into another branch, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: on a conflict merge develop in yourself (`git merge origin/develop -m "chore:[#234] merge develop into feat/checks-and-schemas"`), keeping both sides. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, PF-01.5 on a slow runner, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- The laptop has 8 GB of memory: one `cargo` command at a time, and never Playwright. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/checks-and-schemas/`.
- A size budget may be raised only when the feature needs it, after making it small, with the numbers in Handoff (owner, 2026-12-24). Speed budgets stay.
- Another session works on the playground (`routes/draw/`, `features/diagrams/`, `features/dashboard/`, the server's crate): change none of its files; in `diagram-editor.svelte` change only what a part needs.
- Both canvases show the same: the design preview gets each screen first, from the components in `canvas-ui/`, `tables-panel/` and `inspector/` which the real editor renders too, and behavior tests run the same steps on both pages. The preview's existing looks do not change where a table has no check and is in the default schema.
- Both cores give the same answers: a rule or an operation changes in Rust and in TypeScript with the shared fixtures.
- Sizes now (gzip): `core.wasm` about 372,500 of 400,000, `export.wasm` 243,701 of 250,360, first load 206,793 of 210,000, all JavaScript about 571,500 of 580,000. Write them in Handoff after every part.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-checks-in-the-core.md` | opus | #990 | Renames, deletes, the two rules, import, export and the databases' own answer (CO-20.4 to CO-20.7) |
| 2 | `part-02-checks-on-both-pages.md` | opus | #991 | The Check field, the Checks section and the badge, on the design preview and the editor (CO-20.1 to CO-20.3) |
| 3 | `part-03-schemas-in-the-core.md` | opus | #992 | Names in several schemas through import, export, rules and a dialect change (DB-09.4 to DB-09.7) |
| 4 | `part-04-schemas-on-both-pages.md` | opus | #993 | The Schema field and the prefix on the design preview and the editor; CHANGELOG and the pull request ready (DB-09.1 to DB-09.3) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 Checks in the core (2026-12-24)
- [x] Part 2 Checks on both pages (2026-12-24)
- [x] Part 3 Schemas in the core (2026-12-24)
- [ ] Part 4 Schemas on both pages (written; its CI, the merge of develop and the pull request's description are left)

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/checks-and-schemas`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser): new screens go into the design preview and the app in one task, without waiting for a look (owner, 2026-12-24; the owner may change what they look like). Reason: the owner's answer.
- D3 (2026-12-24, adviser): the canvas shows a check badge only on columns that have one and a schema prefix only outside the default schema, so diagrams without them look as before, pixel for pixel. Reason: the design preview is the reference.
- D4 (2026-12-24, part 1): a check's expression is never empty: `check.add`, `check.update` and an import refuse or leave out `""`, and CO-20.7's `empty_check` lists one of blanks. Reason: the file format asks for at least one character, so a diagram saved with an empty check did not open again; allowing it needs a new format version, and version 7 is code mode's.
- D5 (2026-12-24, part 1): a rename changes nothing while another column has the old name too, since the name then still means that one. Reason: a rename to a taken name and back would otherwise rewrite the other column's checks.
- D6 (2026-12-24, adviser): `check_unknown_column` lists a column's own check too, with the column among its objects; part 2 does it. Reason: a database refuses such a table either way, so the answer to part 1's open question is yes.
- D7 (2026-12-24, part 2): the budget for all JavaScript is 590,000 instead of 580,000 (582,758 measured; first load keeps 210,000). Reason: the check editors load when first shown and are about 3,000 bytes, the rest is the badge, the design preview's side and the split chunks.
- D8 (2026-12-24, part 2): Add check is in the table's `...` menu on both pages, not beside the Add index button, and the samples have no check. Reason: a new button or a sample's check would change how the design preview looks (D3).
- D9 (2026-12-24, part 3): PostgreSQL compares schema names as written, SQL Server without case; a diagram that comes from another dialect may still have a schema named `public` or `dbo` or one name in two cases, which then counts as the default schema or as one: the duplicate name rule, import, paste and `CREATE SCHEMA` treat it so, and the file keeps it. Reason: DB-09.7 loses nothing in a change of dialect.
- D10 (2026-12-24, part 3): search reads the schema only in a query with a dot. Reason: DB-09.3 asks for `core.` and `core.users`; without a dot `core` would list every column of the schema in the command palette.

## Handoff

- Done: part 1 (CO-20.4 to CO-20.7), part 2 (CO-20.1 to CO-20.3) and part 3 (DB-09.4 to DB-09.7, the core's side of DB-09.2 and the search of DB-09.3, in both cores). All 62 check runs passed on `30bad24b`, the two-schema scripts on PostgreSQL 15 and 19 and SQL Server 2022 among them.
  - `schema_names.rs` / `schema-names.ts`: the default schema of a dialect, `has_schemas`, `schema_name_key`, `is_default_schema_name`, `schema_keys_by_id`, and `shown_schema_names` (by id, the schemas to show before a table's name: none in the default schema or in a dialect without schemas). Part 4's prefix and Schema field ask these.
  - `schema.add` and `schema.update` refuse with `conflict`: "The diagram already has a schema named core" and "public is the default schema of PostgreSQL, so no other schema can have its name". The field can show the core's message.
  - New warning `schema_not_exported` ("users is in the schema core, which MySQL does not have; it is exported without it", object id: the table). `duplicate_table_name` counts all tables together in a dialect without schemas.
  - Faults the fixtures showed, fixed: the import joined `core` and `"Core"` on PostgreSQL; a paste or an import's name clashes compared schemas without case on PostgreSQL and kept a schema named as the default one.
  - `search` finds `core.`, `core.users` and `core.users.em` with every match rule.
- Sizes in CI (gzip): `core.wasm` 385,156 of 400,000, `import.wasm` 755,696 of 820,000, `export.wasm` 243,922 of 250,360. First load and all JavaScript have no change from the core: 208,867 of 210,000 and 582,810 of 590,000 in part 2's CI. Part 4's screens have about 1,100 bytes of first load: load them later, as the check editors (`load-check-editor.ts`).
- Checked by the adviser on 2026-12-24: every check on `730f2525` (part 1), `2f8b9d3c` (part 2) and `e51855c3` (part 3) passed; D7's budget is accepted.
- Left: part 4.
- For part 4: the design preview has no schemas in its tables yet, so `preview-issues.ts` has neither `schema_not_exported` nor the duplicate name across schemas; add them, worded as the core's, with the preview's Schema field. The CHANGELOG has a line for part 3; extend it with the screens.
- A fresh worktree has no WebAssembly modules, and about 240 unit tests time out without them. Build them with `bun run build:wasm` in `apps/web`, with `~/prefetch/dbtablesketch/wasm-bindgen/wasm-bindgen-0.2.130-aarch64-apple-darwin` in `PATH`, then `cargo clean`. They are built here with part 3's core.
- A new conformance check also goes in `crates/dbtablesketch-core-harness/passing-checks.txt`, sorted. A row of text fields inside the attributes row needs `min-w-0`, or it is wider than the panel on a phone. A heading in the Tables list is a `<p>` (axe, heading order).
- Not changed: DBML with `Core` and `core` in a SQL Server diagram still makes two schemas (`dbml/mapping/`), since the text names both.
- Decisions: D1 to D10.
- Files: the ones above, `packages/core-protocol/fixtures/schemas/` (its README says how to rewrite it), `export/schemas.test.ts`, `operations/schema-operations.test.ts`, `crates/dbtablesketch-core/tests/schema_fixtures.rs`, the `schemas*` cases in `fixtures/issues/` and `fixtures/search/`.
- Open questions: none.
