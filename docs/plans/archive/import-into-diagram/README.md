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
- [x] Part 2 Our own files (2026-12-23; `js` fails for the size budgets alone, D6)
- [x] Part 3 One block beside the tables (2026-12-23)
- [x] Part 4 On the real page (2026-12-23)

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
- D10 (2026-12-23, part 2): a paste moves a hand-shaped line's `route` with its tables, in every paste. Reason: its runs are canvas positions and stayed where the copied line was (IM-11.3); a bend is relative and needs no move.
- D11 (2026-12-23, part 2): the design preview's own import (`preview-import-source.ts`, `PreviewDiagram.applyImport`) takes over what Override does to groups and enums, although the Code section does not name it. Reason: it copies the core's result onto the preview, and would have kept the old group and the old values. Its look is unchanged.
- D12 (2026-12-23, adviser): an import is laid out when it is applied, not when it is parsed. Reason: table heights depend on the session's view, and the layout is in `core.wasm` already.
- D13 (2026-12-23, adviser): the layout gap of CV-06.1 is the 80 units an import keeps from the diagram today, on every side; with no side free the block goes right of the whole diagram. Reason: one distance for every import, and that place is always free.
- D14 (2026-12-23, adviser): "from the origin" in CV-06.2 is where Reset all positions starts. Reason: the two then agree, and a reset after an import changes nothing.
- D15 (2026-12-23, owner): the size budgets are raised once, to 400,000 (`core.wasm`), 820,000 (`import.wasm`) and 1,220,000 (both), in #911. D6 is settled with it. Reason: measured size plus about 10%, the rule that set them.
- D16 (2026-12-23, part 3): the app sends the snap step (12 with snapping on, else null) from the real editor, the design preview and both ways of copying into another diagram; the preview also sends whether comments are shown. Reason: these are all the callers of `import.apply`, and an import on the grid has to stay on it in each.
- D17 (2026-12-23, part 3): the tidy layout sets the rows of one column again after sorting it, not of every column, in both cores. Reason: a chain of tables, as in the 1 MiB file, has as many columns as tables. The positions are the same (the auto layout fixtures did not change).
- D18 (2026-12-23, part 4): the real editor fits the view after an import into an empty diagram, in its import source; the design preview does not. Reason: CV-06.2 asks for it, and the preview, which opens on its samples, changes only with the owner's approval.

## Handoff

- Done: all four parts, parts 1 to 3 in both cores.
  Part 1: `ParsedImport.outside_foreign_keys` holds the foreign keys whose table is not in the input. `linksToDiagram` / `links_to_diagram` finds their tables by name for the log and again in `import.apply`.
  Part 2: `convertImport` / `convert_import` gives our own files the diagram's dialect; clashing groups and enums are listed, renamed (Keep both) or replaced (Override).
  Part 3: `layOutImport` / `laid_out` lays out every format but ours by relationships when it is applied or opened, and `importPosition` / `import_position` picks the side. `import.apply` takes an optional `snap_step`, checked as in `layout.auto`. A `position` in the request still wins.
  Part 4: end-to-end tests on both pages in `apps/web/tests/e2e/import-into-diagram.spec.ts`, with the steps it shares with `import-dialog.spec.ts` in `import-dialog-pages.ts`; the view fits an import into an empty diagram (`editor-import-source.ts`, D18); the clash choices say "objects" when a group or enum clashes (`hasOnlyTableConflicts` in `import-flow.svelte.ts`); two CHANGELOG lines.
- Left: the adviser's merge of #901 and the fold. Tests on the real page name IM-13.1, IM-13.2, IM-13.4, IM-11.1, IM-11.2, IM-11.4 and CV-06.1 to CV-06.3; IM-13.3, IM-11.3 and IM-11.5 are tested in the cores. Before ticking IM-13.1, note that its DBML and Rails fixtures wait for IM-09 and IM-10.
- Decisions: D1 to D18 (D18 is part 4's).
- Files: of part 3, `ts-core/import/import-placement.ts` and `crates/dbtablesketch-core/src/import/import_placement.rs`; `tidyPositions` / `tidy_positions` in the two auto layout files, shared with Reset all positions; `IndexEntries::of` in `geometry.rs`; `gridStep` in `layout-state.svelte.ts`; the shared cases `packages/core-protocol/fixtures/import-placement/cases.json` (positions written by `WRITE_IMPORT_PLACEMENT_FIXTURES=1 bunx --bun vitest run src/lib/core/ts-core/import/import-placement.test.ts` in `apps/web`; the side of each case is written by hand); `09-core-interface.md`, Where an import goes.
- Fixtures: in `import-our-files/cases.json` only positions changed (`WRITE_IMPORT_OUR_FILES_FIXTURES=1`, `our-files.test.ts`). `import-links/cases.json` holds no positions, so it did not change.
- Speed (release build on the laptop, 750 chained tables of 30 columns, about the 1 MiB file): the layout takes 2 ms and the placement 1 ms of 160 ms for the whole `import.apply`; without them it is about 157 ms.
- Review of the whole branch (source, interface doc): nothing to fix.
- `open` of an SQL file has no `snap_step`, so a new diagram starts at (80, 80) in whole units, and Reset all positions with snapping on moves it by up to half a step. An import into an empty diagram with snapping on starts at (84, 84).
- `upgrade/blog-version-0` is refused, not imported: version 0 never shipped and only the format's tests have a step for it, so IM-11.5 covers versions 1 to 5.
- Sizes (CI, `b79ac0c6`): `core.wasm` 364,063 of 400,000 bytes and `import.wasm` 740,703 of 820,000, as after part 3; first load 207,019 of 210,000 (206,879 after part 3). It has little room, so the dashboard loads `LayoutState`, which it reads the grid step from, only when it copies.
- The laptop has no `wasm-bindgen`, so the modules' tests, every `apps/web` test that starts the real core and `apps/web`'s typecheck (two missing-module errors) pass only in CI. Sizes can be compared without it: `cargo build -p dbtablesketch-wasm --target wasm32-unknown-unknown --profile wasm-release --locked`, then `gzip -9c` of the `.wasm` (about 14,000 bytes over CI's number).
- CI on part 4's last code commit `b79ac0c6` (`develop` with #907 merged in): 58 checks passed, `js`, `performance`, every `e2e` shard and CodeQL too; only `rust (macos-latest)` had not run, still queued without a runner. The 1 MiB import took 748 ms of 1,350 (apply 347 ms).
- Open questions: one for the owner, not changed: a default that casts to a renamed enum (`'pending'::core.order_status`) keeps the old name in its text.
