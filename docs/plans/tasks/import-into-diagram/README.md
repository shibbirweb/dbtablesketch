# import-into-diagram Imports into a diagram that has tables (#133, #131, #6)

An import knows the diagram it goes into: its foreign keys link to tables on the canvas (IM-13), our own files import with their groups, enums, layout and types (IM-11), and the new tables land as one block beside the tables they link to (CV-06). It covers IM-13.1 to IM-13.4, IM-11.1 to IM-11.5 in `docs/plans/acceptance/03-import-export.md` and CV-06.1 to CV-06.3 in `01-canvas-editor.md`, for the sources there are today, SQL and our JSON; DBML (IM-09), Rails (IM-10) and GitHub (IM-16) use the same way when they come.

The import dialog stays as it is, so no screen changes.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue import-into-diagram part N from docs/plans/tasks/import-into-diagram/README.md.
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
| Worktree | `worktrees/import-into-diagram` | 2026-12-23 |
| Branch | `feat/import-into-diagram` from `origin/develop` at `325d1194`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#133] summary` | 2026-12-23 |
| Pull request | #901 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #133 (IM-13), #131 (IM-11), #6 (CV-06); part sub-issues #902 to #905 under #133 (label `part`) | 2026-12-23 |
| Criteria | IM-13.1 to IM-13.4, IM-11.1 to IM-11.5, CV-06.1 to CV-06.3 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/import-into-diagram`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in `worktrees/laravel-migrations` (`export/` in both cores, and how `import.wasm` is called: `apps/web/src/lib/core/` `wasm-core.ts`, `import-parser-host.ts`, `import-worker.ts`, `jobs.rs`). Stay out of those files. The laptop has 8 GB of memory: one `cargo` command at a time.
- Both cores change together: the Rust core is what the app runs, the TypeScript core (`apps/web/src/lib/core/ts-core`) is the tests' reference and writes the shared fixtures. Rewrite a fixture only with its `WRITE_..._FIXTURES=1` command.
- The whole import stays one undo step (IM-03.3), and a redo gives the same objects with the same ids.
- A parse can run in `import.wasm` and comes back as JSON (`ParsedImport` in `crates/dbtablesketch-core/src/import/mod.rs`, `tests/parsed_import_round_trip.rs`), so a new field there has to survive that way.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Never raise a size budget (`core.wasm` was 342,778 of 360,000 bytes on `develop`); write its size in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/import-into-diagram/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-links-to-existing-tables.md` | opus | #902 | An imported foreign key links to a table on the canvas, in both cores (IM-13) |
| 2 | `part-02-our-own-files.md` | opus | #903 | Our JSON imports into a diagram with its groups, enums, types and layout (IM-11) |
| 3 | `part-03-one-block-beside-the-tables.md` | opus | #904 | Imports are laid out by relationships and placed beside what they link to (CV-06) |
| 4 | `part-04-on-the-real-page.md` | opus | #905 | Tests on the real page, speed, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 Links to existing tables (2026-12-23)
- [ ] Part 2 Our own files
- [ ] Part 3 One block beside the tables
- [ ] Part 4 On the real page

## Decisions

- D1 (2026-12-23, adviser): this task runs beside `laravel-migrations`. Reason: the owner allowed two worktrees (2026-12-23); one changes exports and how the second module is called, the other what an import does to the diagram.
- D2 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/import-into-diagram`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D3 (2026-12-23, adviser): a foreign key linked to a table on the canvas is a line of the import log's warnings, with its line number. Reason: the log has the place for it, and the dialog needs no new part that the design preview would have to show first.
- D4 (2026-12-23, adviser): the links are found when the input is parsed, for the log, and again when it is applied. Reason: the diagram can change between the two, as with name clashes.
- D5 (2026-12-23, part 1): beside the Code section, an open foreign key also lists `missing_from_columns` (columns its own table lacks), so its log line stays what it was in an empty diagram, and the column rules moved to a file of their own, since `core.wasm` needs them without the SQL parser. A name without a schema that two tables of the input have stays today's warning and is not looked up on the canvas. In an empty diagram only the order of warnings on one and the same line can differ from before: the ones about a table outside the input come last.
- D6 (2026-12-23, adviser): the parts go on although this branch and `laravel-migrations` together pass the budgets of `core.wasm` and of both modules. Reason: only the owner changes a budget and has been asked; the pull request does not merge before that is settled.
- D7 (2026-12-23, adviser): clashes of groups and enums count for our own files only; SQL goes on joining an enum of the same name. Reason: IM-11 is about our files, and a dump that repeats a type should not copy it. The owner may change it.
- D8 (2026-12-23, adviser): Override changes an enum in place and replaces a group. Reason: deleting the enum would break the columns of tables that are not in the import.
- D9 (2026-12-23, adviser): only our own files are converted to the diagram's dialect. Reason: IM-11.4 asks it for them; SQL keeps its types as written, with the warning.

## Handoff

- Done: part 1, in both cores. Every check run on its code commit `32f34714` passed, but `rust (macos-latest)`, cancelled without a runner.
  `ParsedImport.outside_foreign_keys` (a list of `ImportedForeignKey`) holds the foreign keys whose table is not in the input. `linksToDiagram` / `links_to_diagram` finds their tables by name for the log (`import.parse`, `open`) and again in `import.apply`, which passes the relationships to `objects.paste` as `links_to_diagram`.
- Left: parts 2 to 4. The adviser writes the Code sections of parts 2 to 4 just before each starts.
- Decisions: D1 to D9 (D6 to D9 are for part 2).
- Files: `ts-core/import/links-to-diagram.ts` and `foreign-key-columns.ts` (the column and key rules both kinds of foreign key share), their Rust twins in `crates/dbtablesketch-core/src/import/`; the shared cases `packages/core-protocol/fixtures/import-links/cases.json`, which both cores' tests run (add a case there, not in one core); `09-core-interface.md`.
- For the next parts: `linksToDiagram` returns the links before the paste, so part 3 can read from them which canvas tables an import links to. Our JSON gives an empty list. `FixedEnvironment` in the Rust tests repeats its ids every 16, so a test with many objects needs its own (`CountingEnvironment` in `links_to_diagram_tests.rs`).
- Sizes (CI, `32f34714`): `core.wasm` 354,686 of 360,000 bytes, `import.wasm` 677,326 of 750,000. Only 5,314 bytes are left in `core.wasm`. Part 1 costs about 9,000 (its build against the one of `325d1194`, measured the same way); simpler map types in `links_to_diagram.rs` saved only 500, so they were not kept.
- The laptop has no `wasm-bindgen`, so the modules' tests, `scripts/design-preview-flag.test.ts` and `apps/web`'s typecheck (two missing-module errors) pass only in CI. Sizes can be compared without it: `cargo build -p dbtablesketch-wasm --target wasm32-unknown-unknown --profile wasm-release --locked`, then `gzip -9c` of the `.wasm` (about 14,000 bytes over CI's number).
- Open questions: where parts 2 and 3 find room in `core.wasm` if they need more than 5,314 bytes, since the budget is not raised. Work that needs no diagram can go in the parse, which is in `import.wasm`.
