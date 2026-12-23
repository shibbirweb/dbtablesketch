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
- [ ] Part 2 Everything the text says
- [ ] Part 3 Refusals, files and speed
- [ ] Part 4 DBML in the app

## Decisions

- D1 (2026-12-23, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/dbml-import`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-23, adviser): the DBML reader is a third module, `dbml.wasm`, run by the import worker, and is not fetched at idle. Reason: it adds about 96,000 bytes where `import.wasm` has about 10,000 left; most people never read DBML, and code mode will load the same reader when it opens. The cost is a fetch at the first DBML import and no DBML import offline before that.
- D3 (2026-12-23, adviser, the owner may change): the new module's budget is its measured size in CI and 5% on top. Reason: the budgets the owner approved cover the two modules that load with the editor, and stay as they are.
- D4 (2026-12-23, adviser): a DBML text is read in the open diagram's dialect; a `database_type` it names is told in the log, and is the dialect when there is no diagram. Reason: DBML's types are free words, and the mapping reads them as a dialect has them.
- D5 (2026-12-23, adviser): File > Open takes `.rb` as well as `.dbml`. Reason: the core opens both, and one list of files says which (`archive/rails-import/`, D22).
- D6 (2026-12-23, part 1): detection also knows a `Note` block with a name, and skips the front matter a text can start with. Reason: two of the reader's own fixtures are found only so.

## Handoff

- Done: part 1. `dbml.wasm` is built from `dbtablesketch-wasm` with the feature `dbml-import`, has its budget, and the import worker loads it the first time a parse request has the format `dbml`. A DBML text is detected and its schema comes through `import.parse`, `import.apply` and `open`.
- Checked by the adviser on 2026-12-23: every check on `33d6aed7` passed, macOS too.
- Left: parts 2 to 4.
- Features: `import-parsers` is what the parsers share (`Importer::start`, which now gives `None` when the build has no parser for the format); `import` and `dbml-import` turn it on. Code used by the DBML importer alone sits behind `dbml-import`.
- For part 2, `import/dbml_importer.rs`:
  - The whole mapped schema goes into `ParsedImport`, with the diagnostics as warnings with their line (`warnings_from`, one pass over the text). `skipped` and `outside_foreign_keys` are empty, and groups and notes have no layout yet.
  - The dialect is the chosen one, the diagram's, or MySQL. A `database_type` without a diagram (D4) is not used yet.
  - The start layout is `import/import_layout.rs`, taken out of the SQL builder.
- For part 3: the parse runs in one slice, so a long text reports no progress and is not stopped until it ends. An error in the text is a warning so far, never a refusal.
- For part 4: the import dialog detects DBML already, but its format list has no entry for it, and there is no CHANGELOG line. `core-wasm-loading.spec.ts` reads a DBML text in the dialog.
- The four fixtures of `dbml/fixtures/dbml-core/` that hold only tokens, no block, are not detected as DBML (named in `dbml_importer_tests.rs`).
- The TypeScript core skips the one conformance check of DBML (`core-worker.test.ts`).
- Decisions: D1 to D6.
- Sizes (gzip, CI on `3f345550`): `core.wasm` 397,452 of 400,000, `import.wasm` 795,703 of 820,000, both 1,193,155 of 1,220,000, `dbml.wasm` 169,481 of 177,955 (5% on top, D3), first load 207,098 of 210,000. `core.wasm` has 2,548 bytes left, so later parts add nothing to it; `dbml.wasm` has 8,474 left for parts 2 and 3.
- Files: `crates/dbtablesketch-core/src/import/` (`dbml_importer.rs`, `dbml_importer_tests.rs`, `import_layout.rs`), `crates/dbtablesketch-wasm/`, `apps/web/src/lib/core/` (`import-worker.ts`, `import-module-host.ts`, `import-module-loading.ts`), `scripts/build-wasm.ts`, `scripts/bundle-size.ts`.
- Open questions: none.
