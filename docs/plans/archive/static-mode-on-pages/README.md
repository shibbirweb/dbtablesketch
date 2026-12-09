# static-mode-on-pages Static mode on Pages: About, newer files, offline after load, deep links

Delivers PROGRESS.md Next up 1: Help > About with the version, channel, source code and docs (PG-10.3), a file from a newer `format_version` opening read-only with a warning in the editor (PG-09.4), the app prefetching its on-demand code after start so every Phase 1 feature works with the network blocked once the app has loaded, and calling no server but its own static files (PG-10.2), and tests that name PG-10.1 for the deploy under `/dbtablesketch/app/` and its deep links. Not in this plan: install and offline after a reload (PG-18, Phase 4b), cloud storage (PG-12 to PG-16, Phase 5), the Rust WASM core and its `import.wasm` prefetch (later phases).

The work is split into 5 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue static-mode-on-pages part N from docs/plans/tasks/static-mode-on-pages/README.md.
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
| Worktree | `worktrees/static-mode-on-pages` | 2026-12-06 |
| Branch | `feat/static-mode-on-pages` from `origin/develop` at `7867c66`; every part pulls it first | 2026-12-06 |
| Commits | `<type>:[#N] summary`, `#N` the feature issue of the part (Parts table) | 2026-12-06 |
| Pull request | #489 (draft; part 5 marks it ready) | 2026-12-06 |
| CI | every part | 2026-12-06 |
| Issues | features #248 PG-09, #249 PG-10; part sub-issues in the Parts table (label `part`) | 2026-12-06 |
| Criteria | PG-09.4, PG-10.1 to PG-10.3 in `docs/plans/acceptance/02-diagrams-and-storage.md` | 2026-12-06 |

The preview (`apps/web/src/lib/features/design-preview/`, `/d/online-shop`) is the reference for the editor. Part 1 adds the About dialog to it and to the real editor as one shared component (D3). No other part changes the preview.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/static-mode-on-pages`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- UI code reaches the core only through `CoreClient` and `CoreSession`; storage only through the classes in `apps/web/src/lib/storage/` (10-architecture.md, Frontend patterns).
- A behavior both editors have is tested on both: loop over `sides` from `apps/web/tests/e2e/canvas-behavior-pages.ts` and name the criterion in the test title.
- New e2e tests go in the spec file the part names, never appended to an existing large spec.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-about-dialog.md` | sonnet | #484 | Help > About opens a shared About dialog with the version, channel, license and links to the source code and docs, on the preview and the real editor (PG-10.3) |
| 2 | `part-02-newer-file-read-only.md` | opus | #485 | A `.dbts.json` file from a newer `format_version` opens read-only in the editor with a warning banner; editing and saving stay off, viewing, search and export work (PG-09.4) |
| 3 | `part-03-prefetch-on-demand-code.md` | opus | #486 | After start the app loads every route's code and keeps the core worker's script, so the list and the editor open with the network blocked (PG-10.2, first half) |
| 4 | `part-04-offline-feature-tour.md` | opus | #487 | An e2e tour of the Phase 1 features with the network blocked after load, and a check that no request leaves the app's own origin; anything still fetched on demand is fixed (PG-10.2) |
| 5 | `part-05-pages-deep-links-and-ready.md` | sonnet | #488 | Pages site tests named PG-10.1 (the app under `/dbtablesketch/app/`, deep links to `/app/d/<id>` load the editor); every check green, the pull request ready |

The parts run one at a time, in order: 4 builds on 3; 1, 2 and 5 stand alone but run in this order on the one branch.

## Status

- [x] Plan drafted 2026-12-06.
- [x] Part 1 About dialog (2026-12-06)
- [x] Part 2 Newer file read-only (2026-12-06)
- [ ] Part 3 Prefetch on-demand code
- [ ] Part 4 Offline feature tour
- [ ] Part 5 Pages deep links and ready

## Decisions

- D1 (2026-12-06): every part commits and pushes to `feat/static-mode-on-pages`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-06): parts 1 and 5 run on Sonnet, the rest on Opus. Reason: part 1 is a dialog copied from `shortcuts-sheet.svelte` and wired the way the shortcuts sheet is, part 5 a spec file that copies the Pages site's existing deep link tests, both from exact Code sections; parts 2 to 4 touch the open flow, worker start and offline behavior.
- D3 (2026-12-06): the About dialog is one component in `features/canvas-ui/`, rendered by the preview and the real editor, so both match without a pixel comparison; it shows the version, the channel, the license (AGPL-3.0) and two links, Source code and Documentation, opened in a new tab. No owner review pause: PG-10.3 does not ask for one, and the owner sees the dialog in the pull request. Reason: AGENTS.md (the preview is the reference; shared components in `canvas-ui/`) and PG-10.3's wording.
- D4 (2026-12-06): the newer-file warning is a banner in the real editor in the style of the tab lock banner (`diagram-editor.svelte`, `read-only-banner`), with the core's warning text; it is not added to the preview, which opens no files. Reason: the preview has no file opening to show it on, and the banner reuses an existing look.
- D5 (2026-12-06): PG-10.2 is tested in the app's e2e (`apps/web`, the build `vite preview` serves under the base path) with Playwright's `context.setOffline(true)` after the first page load, never by a reload while offline (that is PG-18's service worker). Reason: PG-10.2 says "once the app has loaded", and a reload offline needs install.
- D6 (2026-12-06): the plan pauses after part 2; the owner continues it later from a fresh adviser session, which starts part 3 (its Code section is written). Reason: the owner's request (2026-12-06).
- D7 (2026-12-09): the pull request merges after part 2, with PG-09.4 and PG-10.3 done; parts 3 to 5 (PG-10.2 and PG-10.1) are not built here and move to a new plan, which can start from their part files in the archive (part 3's Code section is written). Reason: the owner's choice (2026-12-09), "Merge #489 as it is".

## Handoff

Each part replaces this section when it ends.

- Done: part 2. `features/diagrams/newer-file-warning.ts` (`newerFileWarning(isReadOnly, warnings)`) with 3 unit tests (`newer-file-warning.test.ts`), `messages.newerFile` in `en.ts`, the banner `data-testid="newer-file-banner"` (an `aside` named "File from a newer version") above the tab lock banner in `diagram-editor.svelte`, e2e `apps/web/tests/e2e/open-newer-file.spec.ts` (3 tests, real editor only), CHANGELOG line. `bun run check` and the unit tests pass; e2e runs in CI (see the part's commit).
- Left: parts 3 to 5 move to a new plan (D7); this pull request merges with parts 1 and 2.
- Decisions: none new. Changes from the Code section: the newer blog fixture is PostgreSQL (not MySQL), so the export test uses File > Export > PostgreSQL; its table ids are UUIDs, so the tests count `[data-table-node]` (2) instead of `[data-table-node="users"]`; the toolbar's Table button is disabled while read-only, so the test checks it is disabled and the count stays 2; menu item names end with their shortcut, so Save and Save as match `/^Save(?! as)/` and `/^Save as/`.
- Left as is (not fixed here): reloading a newer file's tab finds no saved diagram, since a read-only file is never written to browser storage.
- Files: the ones above.
- Open questions: none.
