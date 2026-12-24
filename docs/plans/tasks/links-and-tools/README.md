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
- Budgets are never raised: first load 210,000 (about 3,000 left, so link reading and the pages load on demand and their words go in message files of their own), all JavaScript 580,000, `core.wasm` 400,000, `import.wasm` 820,000. Write the sizes in Handoff after every part.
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
- [ ] Part 2 The tools pages
- [ ] Part 3 The SQL formatter in the core
- [ ] Part 4 The formatter's page
- [ ] Part 5 Links with changes

## Decisions

- D1 (2026-12-24, adviser): standing approvals apply (owner, 2026-12-03, 2026-12-05): parts commit and push to `feat/links-and-tools`, CI on every part, a draft pull request and part issues; the adviser merges on green. Reason: delivery mode.
- D2 (2026-12-24, adviser, the owner may change what the pages look like): the tools pages are built from shared components, shown in the design preview first and in the app in the same task, without waiting for the owner's look. Reason: the owner's standing "never wait".
- D3 (2026-12-24, adviser): a signed-out visitor who opens a link on a server's `/`, or presses Create diagram on a tools page there, needs `/draw` (PG-01), which the next task builds. Until then the server sends the link to `/login` as every page, and Create diagram goes there too, saying that it needs signing in; PG-04.4 is ticked with that task. Reason: `/draw` is a feature of its own.
- D4 (2026-12-24, adviser): the links and pages come before the formatter and `#patch=`. Reason: only the last ones change Rust, and need the room the export module (#964) makes.

- D5 (2026-12-24, part 1): a diagram from a link is a draft (`openedLink` on the file `OpenedFileHandOff` carries, `isLinkDraft` of `controller.openFile`): autosave leaves it alone until Save has stored it, on a server too. Other files opened on a server keep autosaving as before. Reason: PG-04.4 and PG-17.4, without changing File > Open.
- D6 (2026-12-24, part 1): a hash must be one `key=text` part: a bare `&` in it, also in the text, is a wrong link. Reason: cutting the text at the `&` would lose the rest without a word.

## Handoff

- Done: part 1. A hash on `/` opens a new unsaved diagram in both builds: `features/diagram-links/` reads it (`diagram-link.ts`), opens it (`open-diagram-link.ts`), and shows a problem (`link-problem-dialog.svelte`) or the import log once in the editor (`opened-link-log.svelte`); `load-diagram-links.ts` (new, not in the plan) loads them on demand and with the idle prefetch. `/login` hands its hash on. `src/hooks.client.ts` (new, not in the plan) replaces a badly encoded hash before SvelteKit's router starts, which decodes it on entering any page and stops on such a one. The build drops a `decodeURIComponent` call whose result is unused, also inside `try`: use the result. `import-log.svelte` is the list taken out of the import dialog's Review, with the same markup.
- Checked by the adviser on 2026-12-24: every check on `998e35d8` (part 1) passed.
- The production build drops a call whose result is not used, `decodeURIComponent` in a `try` too: a unit test runs the source and does not see it, so look at the built file or let a browser test cover it.
- Left: parts 2 to 5.
- For part 2: `openDiagramLink(address, { startSession, signal })` answers `{ ok, opened }` or `{ ok: false, problem }`; a page that has a text of its own can reuse `openInput` in the same file (not exported yet). Hand the result over as `openLinkInHash` in `routes/+page.svelte` does. For part 5: `readDiagramLink` answers "wrong_link" for `patch` until it is added to `diagramLinkKinds`.
- Files: `apps/web/src/lib/features/diagram-links/`, `i18n/diagram-link-messages.ts`, `routes/+page.svelte`, `features/shell/diagram-editor.svelte`, `features/diagrams/opened-files.ts`. Tests: Vitest beside each file, `tests/e2e/diagram-links.spec.ts`, `tests/server/diagram-links.spec.ts`, shared steps in `tests/e2e/diagram-links-pages.ts`.
- Not tested in a browser: a link with over 10 MB of text, since Chromium takes no address over 2 MB. Vitest covers it with the real core, and Playwright covers a GitHub file over the limit.
- Not covered: a visitor who goes from `/login` to `/sign-up` loses the link (D3 names only signing in; `/draw`, PG-01, replaces this).
- After an edit, the recovery draft in browser storage holds the diagram, as for every unsaved diagram (PG-11.4); before one, nothing does.
- Sizes (local build, gzip): first load 207,678 of 210,000; all JavaScript 541,339 of 580,000; `core.wasm` 397,106 of 400,000; `import.wasm` 818,263 of 820,000 (no Rust changed).
- Decisions: D1 to D6.
- Open questions: none.
