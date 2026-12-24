# links-and-tools Links and tools pages (#117)

A link can hold a schema and open as a new diagram, and small pages turn SQL or DBML into a diagram and format SQL, without the editor. It covers PG-04 in `docs/plans/acceptance/02-diagrams-and-storage.md`, and IM-12 and TL-01 in `docs/plans/acceptance/03-import-export.md`.

Reading a schema, its log and the layout are built (IM-01 to IM-16, CV-05); the formatter is new.

The work is five parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue links-and-tools part N from docs/plans/tasks/links-and-tools/README.md.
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
| Worktree | `worktrees/links-and-tools` | 2026-12-24 |
| Branch | `feat/links-and-tools` from `origin/develop` at `af7cbb06`; each part pulls it first | 2026-12-24 |
| Commits | `<type>:[#117] summary` | 2026-12-24 |
| Pull request | #975 (draft; part 5 marks it ready) | 2026-12-24 |
| CI | every part | 2026-12-24 |
| Issues | #117 (PG-04), with #132 (IM-12) and #229 (TL-01); part sub-issues #970 to #974 (label `part`) | 2026-12-24 |
| Criteria | PG-04.1 to PG-04.6, IM-12.1 to IM-12.4, TL-01.1 to TL-01.6 (tests name them; the adviser ticks them at the fold) | 2026-12-24 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/links-and-tools`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api "repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest"`) before writing that CI is green. When a push gets only a few checks, look at `gh pr view <n> --json mergeable`: a conflict with `develop` stops CI; say so and end the part as blocked. Known flakes, re-run once (`gh run rerun <run> --failed`, newest commit only): SE-04.1, CV-25.4, an apt 403 while installing Playwright.
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Another session may work in another worktree. The laptop has 8 GB of memory: one `cargo` command at a time.
- What a link or a page is given never leaves the browser: no request, log line or storage key holds it, but for the diagram the person then saves.
- Budgets: a size budget is raised only when the feature needs it after it was made small, with the numbers in Handoff (owner, 2026-12-24); speed budgets are not. First load 210,000 (about 3,000 left, so link reading and the pages load on demand and their words go in message files of their own), all JavaScript 580,000, `core.wasm` 400,000, `import.wasm` 820,000. Write the sizes in Handoff after every part.
- Never run Playwright locally. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/links-and-tools/`.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-links-with-text.md` | opus | #970 | `#ddl=`, `#dbml=` and `#gh=` open a new diagram with its import log (PG-04.1, PG-04.2, PG-04.5, PG-04.6, PG-04.4 but for signed-out visitors) |
| 2 | `part-02-the-tools-pages.md` | opus | #971 | `/tools`, SQL to diagram and DBML to diagram, in the design preview's look and on both builds (IM-12.1 to IM-12.4) |
| 3 | `part-03-the-sql-formatter.md` | opus | #972 | `sql.format` in `import.wasm`, with a fixture for every option and dialect (TL-01.2 to TL-01.5) |
| 4 | `part-04-the-formatter-page.md` | opus | #973 | `/tools/sql-formatter` with its options, Copy and Turn this into a diagram (TL-01.1, TL-01.2, TL-01.5, TL-01.6) |
| 5 | `part-05-links-with-changes.md` | opus | #974 | `#patch=` in the core and the app; CHANGELOG and the pull request ready (PG-04.3) |

## Status

- [x] Plan drafted 2026-12-24.
- [x] Part 1 Links with text (2026-12-24)
- [x] Part 2 The tools pages (2026-12-24)
- [x] Part 3 The SQL formatter in the core (2026-12-24)
- [x] Part 4 The formatter's page (2026-12-24)
- [ ] Part 5 Links with changes

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/links-and-tools`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser, the owner may change what the pages look like): the tools pages are built from shared components, shown in the design preview first and in the app in the same task, without waiting for the owner's look. Reason: the owner's standing "never wait".
- D3 (2026-12-24, adviser): a signed-out visitor who opens a link on a server's `/`, or presses Create diagram on a tools page there, needs `/draw` (PG-01), which the next task builds. Until then the server sends the link to `/login` as every page, and Create diagram goes there too, saying that it needs signing in; PG-04.4 is ticked with that task. Reason: `/draw` is a feature of its own.
- D4 (2026-12-24, adviser): the links and pages come before the formatter and `#patch=`. Reason: only the last ones change Rust, and need the room the export module (#964) makes.

- D5 (2026-12-24, part 1): a diagram from a link is a draft (`openedLink` on the file `OpenedFileHandOff` carries, `isLinkDraft` of `controller.openFile`): autosave leaves it alone until Save has stored it, on a server too. Other files opened on a server keep autosaving as before. Reason: PG-04.4 and PG-17.4, without changing File > Open.
- D6 (2026-12-24, part 1): a hash must be one `key=text` part: a bare `&` in it, also in the text, is a wrong link. Reason: cutting the text at the `&` would lose the rest without a word.
- D7 (2026-12-24, part 2): in static mode Create diagram saves in browser storage also before the person was asked where new diagrams go; a place they chose stays (This device asks for the folder in the click), and Decide later without asking again leaves it unsaved. Reason: IM-12.3 and PG-11.4.
- D8 (2026-12-24, part 2): the design preview's Create diagram only says that it creates none, and a draft from a tools page does not repeat its log in the editor. Reason: the page has shown it.
- D9 (2026-12-24, part 3): a routine or trigger keeps its own line breaks and indentation; only the case of its words, the delimiter and the blank lines around it follow the options. Reason: its body holds statements the layout has no rules for.
- D10 (2026-12-24, part 3): comments come from the importer's scan and not from sqlparser, which gets only the code between them. Reason: sqlparser reads PostgreSQL's `~-- note` as an operator and a name, and a formatter that joined the lines would put code into the comment. The scan now lets PostgreSQL comments hold others, as the server does, in both cores.
- D11 (2026-12-24, part 3): defaults are `indent` 2, `style` standard, every case as written, `logical_operators` after (at the start of the next line), `width` 50, `blank_lines` 1, spaces around operators, the semicolon on the same line. `width` takes 0 to 1000 and `blank_lines` 0 to 5.
- D12 (2026-12-24, adviser): PostgreSQL's comparing operators (`@>`, `<@`, `&&`, `?|`, `?&`, `@@`, `~`, `~*`, `!~`, `!~*`, `<->`) follow the option for spaces like `=`, between two values only; `::` and the arrows into JSON stay as written. Speed is tested by how the time grows with the text, not by a fixed time. Reason: a slow runner failed the fixed one.
- D13 (2026-12-24, part 4): the formatter's page starts at MySQL, the default of a new diagram, and remembers the database and options under `dbtablesketch.sql-formatter`, in the design preview too. Reset options leaves the database. Reason: there is no Auto-detect here, and the preview shows the same page.
- D14 (2026-12-24, part 4): a text goes from one tools page to another in the memory of the tab (`handed-over-text.ts`) and is taken once. Back from SQL to diagram finds the formatter's text; going forward again finds SQL to diagram empty. Reason: neither the address nor the browser's storage may hold it.

## Handoff

- Done: parts 1 to 4. Part 4: `/tools/sql-formatter` in both builds and at `/design-preview/tools/sql-formatter`, listed on `/tools`, with its CHANGELOG line. Files in `apps/web/src/lib/features/tools/`: `sql-formatter-page.svelte` (props only), `app-sql-formatter.svelte` (core session, preferences, the way to SQL to diagram; the preview renders it too), `sql-formatter-options.svelte`, `sql-format-options.ts` (values, ranges, defaults), `sql-formatter-preferences.svelte.ts`, `sql-formatter-state.svelte.ts`, `handed-over-text.ts`. The queue of `TextToDiagramState` (pause, newest text only, new core after a crash) is now `newest-text-answer.ts`, which both states use. `CoreSession.formatSql` sends the request.
- Tests of part 4: Vitest beside the files; `tests/e2e/tools-sql-formatter.spec.ts`, `tests/server/tools-sql-formatter.spec.ts` (signed out), steps in `tests/e2e/tools-sql-formatter-pages.ts`, the page in `axe-every-screen.spec.ts` and `pages-app-deploy.spec.ts`.
- In a browser test, find a choice by `getByRole("combobox", { name })`: the exact text of a label around a `<select>` holds its options too, so `getByLabel` with `exact` finds nothing.
- For the adviser: the slowest end-to-end shard, `e2e (app 1/5)`, took 306 to 436 s before this part and 570 s on `fdabd939`, over the 4 minutes after which `AGENTS.md` asks for another shard. Part 4 did not add one, since it changes the required checks.
- Fixed on the way: "TH-04.4 compare mode on the real editor, over the editor behind it" in `axe-every-screen.spec.ts` (from comparing versions) failed on `0e0765aa` after passing on `fdabd939` with the same app code, because the scan met the "Tagged" message while it faded out. It now waits until the message is gone.
- Not tested in a browser in part 4: a text of several MB handed to SQL to diagram, and scrolling to the place of an error.
- Part 3: `sql.format` (`{ text, dialect, options? }`, answered with `{ text }`; `09-core-interface.md`, Tools) in `crates/dbtablesketch-core/src/sql_format/`, run by `import.wasm` (`WasmSqlFormatter`) in the import worker through `formatSql` of the hosts in `import-module-host.ts`. It needs no diagram, runs beside an import, and can be cancelled.
- After the adviser's check: PostgreSQL's comparing operators are spaced as the others, and the speed test looks at how the time grows, since a fixed time failed on Windows.
- Known limits of the formatter: SQL Server statements with no `;` between them are told apart only at the words the importer's scan knows, so a `SELECT` right after an `UPDATE` follows it without a blank line; it is still the same SQL. A word is left as a name when its place does not show that it is a keyword.
- Tests of part 3: `sql_format/tests.rs` (every SQL file of the importer, hard cases and texts put together at random, against the scan's own tokens), `tests/sql_format_fixtures.rs`, `crates/dbtablesketch-wasm/tests/sql-format.test.ts`, `sql-format-fixtures.test.ts` and `import-module-host-sql-format.test.ts` in the app, and a conformance check the TypeScript core skips (a new check is also listed in `crates/dbtablesketch-core-harness/passing-checks.txt`).
- Part 2: `/tools`, `/tools/sql-to-diagram` and `/tools/dbml-to-diagram` in both builds, and the same components at `/design-preview/tools` (and `/sql-to-diagram`, `/dbml-to-diagram` below it) for the owner's look; a build without the preview answers not found there. The Tools link is a button beside Open file on the start page, since the header has no room at 360 px.
- Checked by the adviser on 2026-12-24: every check on `998e35d8` (part 1), `84713e90` (part 2), `017a494e` (part 3) and `5d740665` (part 4) passed. The shard the slow end-to-end job needs is added by the adviser when no other pull request is open, since it renames required checks. IM-12.4 is complete since part 4.
- `develop` is merged in again after part 2, with the exports in a module of their own (#968). A size budget may be raised when a feature needs it after it was made small (owner, 2026-12-24); all JavaScript is the next to fill up.
- Left: part 5.
- For part 5: `readDiagramLink` answers "wrong_link" for `patch` until it is added to `diagramLinkKinds`.
- New, not in the plan: `features/diagrams/new-diagram-from-text.ts` reads a text into a new diagram, for links and tools pages (taken out of `openInput`); `saveNewDiagram` is taken out of `createNewDiagram`; `vite.config.ts` has a `start-page-modules` chunk group. Without the group the tools pages cut the start page's modules into small chunks and the first load was 210,266 bytes, over its budget: when a new page pushes it up again, look there first.
- The production build drops a call whose result is not used, `decodeURIComponent` in a `try` too: a unit test runs the source and does not see it.
- Files: `apps/web/src/lib/features/tools/`, `i18n/tools-messages.ts`, `routes/tools/`, `routes/design-preview/tools/`, `features/design-preview/preview-tools.svelte`. Tests: Vitest beside the files, `tests/e2e/tools-text-to-diagram.spec.ts`, `tests/server/tools-text-to-diagram.spec.ts`, shared steps in `tests/e2e/tools-pages.ts`, the tools pages in `axe-every-screen.spec.ts`, `guards.rs`, and `website/tests/e2e/pages-app-deploy.spec.ts`.
- Not tested in a browser: This device's folder and Replace questions on a tools page (Vitest covers the choice of place), and a text too long for session storage.
- Not covered: a visitor who goes from `/login` to `/sign-up` loses a link (D3); a tools page's text stays in the tab until that page is opened again.
- `develop` was merged in on 2026-12-24 with comparing versions (`23f99f6b`), by hand in `diagram-editor.svelte`: a diagram from a link ignores `?compare=`, since it is new and has no versions, and the link's log waits while compare mode is open or asked for. No browser test covers the two together, since the app never makes such an address.
- After a merge that changes the core, build the local modules again before Vitest (`bun run build:wasm` in `apps/web`, with `WASM_BINDGEN` set to the pinned CLI, `~/prefetch/dbtablesketch/wasm-bindgen/`), or the compare tests fail on the old ones.
- Sizes after part 4 (local build, gzip): first load 208,125 of 210,000; all JavaScript 575,258 of 580,000 (the formatter's page about 6,300, so part 5 has about 4,700 left); `core.wasm` 370,297 of 400,000; `import.wasm` 754,568 of 820,000. No budget was raised.
- Decisions: D1 to D14.
- Open questions: none.
