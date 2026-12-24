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
- D11 (2026-12-24, part 4): the budget for all JavaScript is 600,000 instead of 590,000 (591,719 measured with the playground merged in; first load keeps 210,000). Reason: the Schema field loads when first shown and is about 2,500 bytes, the rest is the prefix, the design preview's side and what `develop` brought.
- D12 (2026-12-24, part 4): the core sends the schema shown before a table's name as `schema_name` in the light index and the table's render data, and a new request `schemas.get` lists the schemas for the field. Reason: the first load then needs no rule about default schemas, and a dialect without schemas shows nothing by itself.
- D13 (2026-12-24, part 4): the narrowest width a table can be dragged to does not count the schema, a fitted width does. Reason: the schema is cut before the name when there is no room.

## Handoff

- Done: all four parts; every criterion of CO-20 and DB-09 has tests, on both pages where it has a screen.
  - Core: `schema_name` and `schemas.get` (D12), a rename of a schema and a change of dialect name the schema's tables in `changed`, and issue messages write `core.users`.
  - Screens: `inspector/schema-field.svelte` (both pages, through `schema-field-editor.svelte` and the preview's `preview-schema-field.svelte`), `canvas-ui/schema-prefixed-name.svelte` in the lists, the prefix in `table-card.svelte` and `svg-tables.ts`, `canvas-ui/name-with-schema.ts` where a name is text (popup, palette, menus, tooltips, labels).
  - The rules about schema names moved to `packages/file-format/src/schema-names.ts`: compare mode reads them too, and the app build may hold no module of the TypeScript core (CR-04.12).
  - A table can be renamed to a name used in another schema only (`hasTableNamed`).
- Sizes (gzip, built on the laptop): first load 209,055 of 210,000, all JavaScript 591,719 of 600,000, `core.wasm` 386,415 of 400,000, `import.wasm` 755,611 of 820,000, `export.wasm` 243,875 of 250,360.
- SE-05.4, SE-05.1 and SE-05.3 in the browser tests click `order_items`, which the open Issues panel covers at 100%: they passed only when a click came before the canvas took back the browser's scroll, and SE-05.4 failed twice on `93d5b893`. They close the panel first now.
- Left: nothing for a part; the adviser merges and folds.
- Not changed: undo labels name a table without its schema, as they name it everywhere else; DBML with `Core` and `core` in a SQL Server diagram still makes two schemas, since the text names both.
- Decisions: D1 to D13.
- Files: the ones above; tests in `tables-schemas.spec.ts`, `design-parity-schemas.spec.ts`, `schema-field.test.ts`, `svg-tables.test.ts`, the schema cases in `preview-diagram.svelte.test.ts` and a conformance check in `viewing-checks.ts`.
- Open questions: none.
