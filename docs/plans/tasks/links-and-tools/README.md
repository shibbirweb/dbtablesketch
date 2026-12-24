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
- [ ] Part 5 Links with changes (built and tested locally on 2026-12-24, waiting for CI)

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
- D15 (2026-12-24, part 5): a link's operations are tried one by one on a copy of the new diagram, then applied together with the `layout.move` that places the rest. Reason: the layout needs the tables as the last operation leaves them, and it stays one undo step.
- D16 (2026-12-24, part 5): deletes, `dialect.change` and `settings.update` are taken in a link too; only `document.replace` and `objects.paste` are refused. An id stays used after its object was deleted. A failure tells the link's own ids, never the new ones. Reason: PG-04.3 takes the core's `apply` operations, and the writer never sees the new ids.
- D17 (2026-12-24, part 5): the app, not the core, refuses changes over the import limit or nested deeper than 64 levels. Reason: the core gets them read, and drops a message nested over 128 levels without an answer, which left the link opening for ever.

## Handoff

- Done: parts 1 to 4, and part 5 but for its CI (see Status). Part 5: `patch.apply` in the core and `#patch=` in the app, with its words in the CHANGELOG line on links.
- Files of part 5, core: `crates/dbtablesketch-core/src/editing/link_patch.rs` (the request), `link_ids.rs` (new ids for the link's), `link_layout.rs` (tables and notes without a position; `import_position` places the block); `09-core-interface.md`, Editing. App, in `features/diagram-links/`: `link-changes.ts` (the text's shape and the words for a failure), `open-diagram-link.ts`; `CoreSession.applyPatch`.
- Tests of part 5: `editing/link_patch_tests.rs`, `tests/link_patch_fixtures.rs` with `fixtures/link-patch/` (the same files on the built module in `open-diagram-link.test.ts`), a conformance check the TypeScript core skips, `link-changes.test.ts`, and `#patch=` in `tests/e2e/diagram-links.spec.ts` and `tests/server/diagram-links.spec.ts`.
- Known limits of part 5: a group with placed and unplaced tables is drawn around both, so it can cover a table between them. The layout a group stores is the one `group.add` gave it, as after Reset all positions; the canvas draws it around its members. A link whose changes add nothing opens an empty diagram.
- Parts 1 to 4: links in `features/diagram-links/`, reading a text into a new diagram in `features/diagrams/new-diagram-from-text.ts`; the tools pages in `features/tools/`, `routes/tools/` and, for the owner's look, `/design-preview/tools`; the formatter in `crates/dbtablesketch-core/src/sql_format/`, run by `import.wasm`.
- Known limits of the formatter: SQL Server statements with no `;` between them are told apart only at the words the importer's scan knows. A word is left as a name when its place does not show that it is a keyword.
- Not tested in a browser: This device's folder and Replace questions on a tools page (Vitest covers the choice of place), a text too long for session storage, a text of several MB handed from the formatter to SQL to diagram, and scrolling to the place of an error.
- Not covered: signed-out visitors on a server's `/` (PG-04.4, D3, with `/draw`); a visitor who goes from `/login` to `/sign-up` loses a link; a tools page's text stays in the tab until that page is opened again.
- `develop` was merged in with comparing versions (`23f99f6b`): a diagram from a link ignores `?compare=`, and the link's log waits while compare mode is open. No browser test covers the two together.
- For the adviser: the slowest end-to-end shard needs another shard (`AGENTS.md`), added when no other pull request is open, since it renames required checks. When a new page pushes the first load up, look at the `start-page-modules` chunk group in `vite.config.ts` first.
- After a merge that changes the core, build the local modules again before Vitest (`bun run build:wasm` in `apps/web`, with `WASM_BINDGEN` set to the pinned CLI in `~/prefetch/dbtablesketch/wasm-bindgen/`).
- Checked by the adviser on 2026-12-24: every check on `998e35d8` (part 1), `84713e90` (part 2), `017a494e` (part 3) and `5d740665` (part 4) passed.
- Sizes after part 5 (local build, gzip): first load 208,140 of 210,000; all JavaScript 575,991 of 580,000; `core.wasm` 376,547 of 400,000 (6,250 more); `import.wasm` 754,601 of 820,000. No budget was raised.
- Decisions: D1 to D17.
- Left: the adviser's check and merge, ticking the criteria (PG-04.4 stays open), and the fold.
- Open questions: none.
