# dbml-import DBML import (#129)

A DBML text imports as SQL does: pasted, uploaded, dropped or opened, detected, with its tables, relationships, enums, indexes, checks, groups, notes and records, and a log of what was left out. It covers IM-09.1 to IM-09.7 in `docs/plans/acceptance/03-import-export.md` and the DBML part of IM-13.1.

The reader is built (`archive/dbml-parser/`); nothing calls it yet. It fits neither WebAssembly module's budget, so it gets a module of its own that is fetched only when a DBML text is read.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue dbml-import part N from docs/plans/tasks/dbml-import/README.md.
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
| Worktree | `worktrees/dbml-import` | 2026-12-23 |
| Branch | `feat/dbml-import` from `origin/develop` at `eec2ae65`; each part pulls it first | 2026-12-23 |
| Commits | `<type>:[#129] summary` | 2026-12-23 |
| Pull request | #942 (draft; part 4 marks it ready) | 2026-12-23 |
| CI | every part | 2026-12-23 |
| Issues | #129 (IM-09); part sub-issues #938 to #941 (label `part`) | 2026-12-23 |
| Criteria | IM-09.1 to IM-09.7 and IM-13.1 (tests name them; the adviser ticks them at the fold) | 2026-12-23 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/dbml-import`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright. A cancelled `rust (macos-latest)` that no runner took does not fail `passed`: leave it.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session works at the same time in another worktree. The laptop has 8 GB of memory: one `cargo` command at a time.
- DBML is read by the Rust core only. The TypeScript core (`apps/web/src/lib/core/ts-core`), the tests' reference for the rest, has no DBML reader and gets none: it answers `unsupported`, and the tests of this task are Rust tests, tests of the built modules and end-to-end tests.
- The reader's own rules are the decisions D1 to D40 of `archive/dbml-parser/README.md`. This task changes what it reads only to fix a fault, with a test and a decision.
- Rust tests carry `// AC: <id>` directly above the test function, not inside its body.
- Budgets (gzip): `core.wasm` 400,000, `import.wasm` 820,000, both 1,220,000, first load 210,000. Never raise one. Only detection may go into `core.wasm`, and nothing of this task into `import.wasm`. The new module gets its own budget in part 1 (D3). Write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/dbml-import/`.

## Shared result files

None: the output is the code, its fixtures and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-a-module-of-its-own.md` | opus | #938 | `dbml.wasm`, built, measured, fetched when a DBML text is read, with its tables imported |
| 2 | `part-02-everything-the-text-says.md` | opus | #939 | Every object of a text imported and laid out, with the log (IM-09.1 to IM-09.6, IM-13.1) |
| 3 | `part-03-refusals-files-and-speed.md` | opus | #940 | Errors with their place, the round trip of our own DBML, real files, speed (IM-09.7) |
| 4 | `part-04-dbml-in-the-app.md` | opus | #941 | DBML in the import dialog, `.dbml` and `.rb` opened as files, website, CHANGELOG, the pull request ready |

## Status

- [x] Plan drafted 2026-12-23.
- [x] Part 1 A module of its own (2026-12-23)
- [x] Part 2 Everything the text says (2026-12-23)
- [ ] Part 3 Refusals, files and speed
- [ ] Part 4 DBML in the app

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/dbml-import`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): the DBML reader is a third module, `dbml.wasm`, run by the import worker, and is not fetched at idle. Reason: it adds about 96,000 bytes where `import.wasm` has about 10,000 left; most people never read DBML, and code mode will load the same reader when it opens. The cost is a fetch at the first DBML import and no DBML import offline before that.
- D3 (2026-12-23, adviser, the owner may change): the new module's budget is its measured size in CI and 5% on top. Reason: the budgets the owner approved cover the two modules that load with the editor, and stay as they are.
- D4 (2026-12-23, adviser): a DBML text is read in the open diagram's dialect; a `database_type` it names is told in the log, and is the dialect when there is no diagram. Reason: DBML's types are free words, and the mapping reads them as a dialect has them.
- D5 (2026-12-23, adviser): File > Open takes `.rb` as well as `.dbml`. Reason: the core opens both, and one list of files says which (`archive/rails-import/`, D22).
- D6 (2026-12-23, part 1): detection also knows a `Note` block with a name, and skips the front matter a text can start with. Reason: two of the reader's own fixtures are found only so.
- D7 (2026-12-23, part 2): the notes stand below the height the tidy layout gives the tables, which the import works out (`dbml_layout.rs`, `tidy_height`). Reason: `import.apply` moves only the tables, and a change to that would go into `core.wasm`; the whole tidy layout in `dbml.wasm` took it 8,291 bytes over its budget.
- D8 (2026-12-23, part 2): a `Ref` to a table the text lacks is looked up on the canvas only when the text's own table has the foreign key. The other direction, `<>` and a name the text has in another case stay a warning ("There is no table ..."). Reason: `ImportedForeignKey` starts at a table of the import, and a name in another case is more likely a mistake in the text.
- D9 (2026-12-23, part 2): a `Ref` linked to the canvas gets its kind and its optional side from the keys and columns, as SQL's do, not from `-` or `?`; its color and note are not kept. Reason: `ImportedForeignKey` has no field for them, and a new one would go into `core.wasm`.

## Handoff

- Done: parts 1 and 2. Every object of a DBML text is imported and laid out, with the log. 13 texts in `packages/core-protocol/fixtures/dbml-import/` cover the forms of IM-09.1 to IM-09.6; the native core and `dbml.wasm` give the same for each. IM-13.1 and IM-13.2 have DBML cases in `import-links/cases.json`.
- Checked by the adviser on 2026-12-23: every check on `3d4e3649` passed but two macOS jobs that waited for a Mac; part 3's push runs them again.
- Left: parts 3 and 4.
- How it goes: `import/dbml_parse.rs` reads the text (`parse`, `named_dialect`, `map_to_schema`), `dbml/diagnostics/reading_log.rs` makes the log (warnings, left out blocks, lines of the outside foreign keys), `import/dbml_layout.rs` the layout. `import/dbml_importer.rs` keeps the detection. The mapping has `outside_relationships` beside its problems; code mode still sees the "There is no table" error.
- Sizes (gzip, built locally): `core.wasm` 397,403 of 400,000, `import.wasm` 795,639 of 820,000, both 1,193,042 of 1,220,000, `dbml.wasm` 176,033 of 177,955.
- For part 3, **`dbml.wasm` has 1,922 bytes left** for the refusal and the steps. If they do not fit, the budget is the owner's or the adviser's to decide. Laying the notes out in `import.apply` (`laid_out`, which gets their places from `tidy_positions` and drops them) would free some of it (not measured; all of `dbml_layout.rs` is about 5,000), but it goes into `core.wasm`, which the rules keep for detection.
- For part 3: the parse is still one slice, and an error in the text is still a warning. `columns_by_reference` calls itself once per table of a chain of references, now in `dbml.wasm` too, so a hostile text can be one long chain.
- For part 4: no CHANGELOG line yet, and the dialog's format list has no DBML. A custom setting or `~partial` in a table is logged as "Not shown on the diagram yet" with its line, the words CM-05.6 fixes, which do not name it.
- A group with tables has only a small place of its own in the corner of the import, since the canvas draws it around its tables.
- The TypeScript core's test of `import-links/cases.json` leaves the DBML cases out.
- Decisions: D1 to D9.
- Files: `crates/dbtablesketch-core/src/import/` (`dbml_parse.rs`, `dbml_layout.rs`, `dbml_importer.rs`, `dbml_importer_tests.rs`), `src/dbml/diagnostics/reading_log.rs`, `src/dbml/mapping/outside_relationships.rs`, `tests/dbml_import.rs`, `packages/core-protocol/fixtures/dbml-import/`, `crates/dbtablesketch-wasm/tests/wasm-core.test.ts`.
- Open questions: none.
