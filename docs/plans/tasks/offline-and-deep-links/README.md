# offline-and-deep-links Offline after load and Pages deep links

Delivers PROGRESS.md Next up 1: the app prefetches its on-demand code after start so every Phase 1 feature works with the network blocked once the app has loaded, and calls no server but its own static files (PG-10.2), and tests that name PG-10.1 for the deploy under `/dbtablesketch/app/` and its deep links. It continues parts 3 to 5 of `docs/plans/archive/static-mode-on-pages/` (D7 there). Not in this plan: install and offline after a reload (PG-18, Phase 4b), cloud storage (PG-12 to PG-16, Phase 5), the Rust WASM core and its `import.wasm` prefetch (later phases).

The work is split into 3 short parts. Run each part in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue offline-and-deep-links part N from docs/plans/tasks/offline-and-deep-links/README.md.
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
| Worktree | `worktrees/offline-and-deep-links` | 2026-12-09 |
| Branch | `feat/offline-and-deep-links` from `origin/develop` at `f4ed5a0`; every part pulls it first | 2026-12-09 |
| Commits | `<type>:[#249] summary` (#249 is the PG-10 feature issue) | 2026-12-09 |
| Pull request | #496 (draft; part 3 marks it ready) | 2026-12-09 |
| CI | every part | 2026-12-09 |
| Issues | feature #249 PG-10; part sub-issues in the Parts table (label `part`) | 2026-12-09 |
| Criteria | PG-10.1 and PG-10.2 in `docs/plans/acceptance/02-diagrams-and-storage.md` (lines 68 and 69) | 2026-12-09 |

No part changes the design preview (`apps/web/src/lib/features/design-preview/`, `/d/online-shop`); the prefetch only loads its code.

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/offline-and-deep-links`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and fix what this part broke.
- Never close or edit the part issues; the adviser closes each one once it has checked the part.
- UI code reaches the core only through `CoreClient` and `CoreSession`; storage only through the classes in `apps/web/src/lib/storage/` (10-architecture.md, Frontend patterns).
- New e2e tests go in the spec file the part names, never appended to an existing large spec.
- No em-dash characters in any file.

## Shared result files

None: the output is the code and its tests. Handoff carries what the next part needs.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-prefetch-on-demand-code.md` | opus | #493 | After start the app loads every route's code and keeps the core worker's script, so the list and the editor open with the network blocked (PG-10.2, first half) |
| 2 | `part-02-offline-feature-tour.md` | opus | #494 | An e2e tour of the Phase 1 features with the network blocked after load, and a check that no request leaves the app's own origin; anything still fetched on demand is fixed (PG-10.2) |
| 3 | `part-03-pages-deep-links-and-ready.md` | sonnet | #495 | Pages site tests named PG-10.1 (the app under `/dbtablesketch/app/`, deep links to `/app/d/<id>` load the editor); every check green, the pull request ready |

The parts run one at a time, in order: 2 builds on 1; 3 stands alone but runs last on the one branch.

## Status

- [x] Plan drafted 2026-12-09.
- [x] Part 1 Prefetch on-demand code (2026-12-09)
- [x] Part 2 Offline feature tour (2026-12-09)
- [x] Part 3 Pages deep links and ready (2026-12-09)

## Decisions

- D1 (2026-12-09): every part commits and pushes to `feat/offline-and-deep-links`, CI runs on every part, the adviser opens the draft pull request and the part issues, and merges once every check passes. Reason: delivery mode with sync, the project's standing choices (`docs/plans/tasks/README.md`) and the owner's standing merge-on-green permission (2026-11-29).
- D2 (2026-12-09): part 3 runs on Sonnet, parts 1 and 2 on Opus. Reason: part 3 is a spec file that copies the Pages site's existing deep link tests from an exact Code section; parts 1 and 2 touch worker start and offline behavior. Same split as D2 of the archived static mode plan.
- D3 (2026-12-09): PG-10.2 is tested in the app's e2e (`apps/web`, the build `vite preview` serves under the base path) with Playwright's `context.setOffline(true)` after the first page load, never by a reload while offline (that is PG-18's service worker). Reason: PG-10.2 says "once the app has loaded", and a reload offline needs install (D5 of the archived plan).
- D4 (2026-12-09): the part issues are new (#493 to #495); the archived plan's #486 to #488 stay closed as moved. Reason: the issue titles name this plan's parts.
- D5 (2026-12-09, part 1): `startCoreWorker` starts from the kept Blob URL (`keptCoreWorkerScriptUrl()`, null until kept) and otherwise keeps `new Worker(new URL("./core-worker.ts", import.meta.url), ...)`; the `?worker&url` import is used only to fetch the script. The prefetch marks `<html data-app-code-prefetched="true">` when done, and the offline tests wait for it. Reason: under Vitest (Bun) `?worker&url` is a root path (`/src/lib/core/core-worker.ts?worker_file&type=module`) that a Worker cannot load, which failed 4 existing tests; Vite needs the worker options inline. Both forms build to the same single worker file (checked with and without `PUBLIC_BASE_PATH`). Waiting on resource timing entries would race the route preloads.

## Handoff

Each part replaces this section when it ends.

- Done: part 3. `website/tests/e2e/app-deep-links.ts` (new) holds `expectPathname`, `deepLinkDiagramName`, `createDiagramInApp` and `expectAppAtDeepLinkDiagram`, moved unchanged from `site.spec.ts`, which imports them. `pages-app-deploy.spec.ts` has 3 PG-10.1 tests: the app loads under `/dbtablesketch/app/` with every script from there; a deep link to `/app/d/<id>` loads the editor in a new tab and after a reload; a deep link to an unknown id shows the app's own "This diagram is not in this browser" text and its "Back to your diagrams" link, not the website's not found page. `bun run check` passes; the website e2e runs only in CI.
- Criteria for ticking at the fold: PG-10.1 is covered by `pages-app-deploy.spec.ts` (3 tests); PG-10.2 by `offline-after-load.spec.ts`, `offline-feature-tour.spec.ts` and `offline-same-origin.spec.ts` in `apps/web/tests/e2e/` (10 tests).
- Left: the adviser checks CI on the head commit, closes #495, merges and folds.
- Decisions: none new.
- Files: `website/tests/e2e/app-deep-links.ts`, `pages-app-deploy.spec.ts`, `site.spec.ts`.
- Open questions: none.
