# Roadmap issue sync

Task: check the GitHub roadmap issues and project board #8 against the plan
and sync them (#278, DR-07). Worktree `worktrees/roadmap-issue-sync`, branch
`chore/roadmap-issue-sync` from `develop` at `25a7774`.

## Findings (2026-11-30)

Checked with `bun scripts/roadmap/sync.ts --dry-run` and a one-off
comparison of every roadmap item (`buildRoadmap()`, the acceptance status
table in `docs/plans/acceptance/README.md`, `roadmap-issue-numbers.json`)
against `gh issue list` and `gh project item-list 8`.

- Content drift: 7 issues whose acceptance criteria were ticked since the
  last sync: #50 (DB-01), #111 (DM-04), #247 (PG-08), #248 (PG-09), #281
  (WS-03), #283 (WS-05), #284 (WS-06). Every other issue body, title,
  milestone and label set on GitHub matches the plan. 0 to create, 311 in
  the roadmap.
- Labels and milestones: no drift.
- Orphans: none. 311 issues on GitHub, 311 board items, every one mapped to
  a roadmap item; every acceptance table row has a roadmap issue.
- Field drift: NV-10 (#345, Phase 4b) has no Phase on the board. The
  board's Phase field was created before Phase 4b existed, and `sync.ts`
  only creates missing fields, never missing options, so the value was
  silently skipped (`setFields` ignores an unknown option) and its
  `fieldsHash` saved as if set.
- Closed by a merged pull request while not Accepted (the board moved them
  to Done):
  - #1 (CV-01, Not started), closed by #316, a `chore:[#274]` pull request
    (a stray closing keyword).
  - #255 (CR-06, In progress), closed by #333.
  - #279 (WS-01, In progress), closed by #323.
- Status drift: the board has 303 Todo, 1 In Progress (DR-01), 7 Done
  (PLAN-01 to PLAN-04, closed and finished, plus #1, #255, #279). Mapping
  the acceptance status (Not started to Todo, In progress to In Progress,
  Accepted to Done) gives 15 changes:
  - Todo to In Progress: #50 DB-01, #111 DM-04, #247 PG-08, #248 PG-09,
    #250 CR-01, #273 DR-02, #274 DR-03, #277 DR-06, #278 DR-07, #281
    WS-03, #283 WS-05, #284 WS-06.
  - Done to In Progress: #255 CR-06, #279 WS-01.
  - Done to Todo: #1 CV-01.
- Task items (not in the acceptance table): PLAN-01 to PLAN-04 are closed
  and Done (the docs exist); SPIKE-01 to SPIKE-05 and UPKEEP-01 are open
  and Todo, which matches the plan (no spike has started).

## What changed on GitHub

- `bun scripts/roadmap/sync.ts` updated the 7 issue bodies (#50, #111,
  #247, #248, #281, #283, #284); a second dry run changes nothing.
- Owner approved (2026-11-30) all 15 Status changes, reopening #1, #255
  and #279, adding Phase 4b, and keeping Status in step from now on.
- Reopened #1, #255 and #279 (by hand, `gh issue reopen`).
- The new `sync.ts` added the Phase 4b option to the board's Phase field
  (existing option ids kept) and set 16 items: the 15 Status changes and
  #345 (NV-10) Phase 4b. A before and after comparison of every board item
  shows exactly those 16 values changed. Board now: 292 Todo, 15 In
  Progress, 4 Done (PLAN-01 to PLAN-04). A dry run afterwards changes
  nothing.

## Decisions

- Board Status follows the acceptance status table
  (`boardStatusForAcceptance` in `config.ts`): Not started (or no row) to
  Todo, In progress to In Progress, Accepted to Done, Dropped left as it
  is. Task issues get Todo when first added and then keep their Status.
- Each run reads the board once (`gh project item-list`) and sets only the
  Area, Phase, Target and Status values that differ. This replaces the
  per-item `fieldsHash` in `roadmap-issue-numbers.json` (removed), which
  is how NV-10's missing Phase went unnoticed.
- Missing options are added to existing fields, sending the existing
  options back with their ids so no item loses its value.
- Closed issues the plan does not mark Done are reported at the end of a
  run, never reopened by the sync.
- Tests name DR-07.3 (sync, second run changes nothing), DR-07.2 (status
  mapping) and DR-07.1 (an unknown acceptance status fails
  `plan.ts --check`). No new criterion was added; the adviser may want a
  DR-07.4 for "board Status follows the acceptance status".

## Left

- The adviser checks CI on the head commit and merges #358.

## Branch, pull request and CI

- Branch `chore/roadmap-issue-sync`, pushed. Pull request #358 into
  `develop`. CI on `55335c9`: every check passed, CodeQL too. This commit
  only updates this file, so CI runs again on it.

## Update log

- 2026-11-30: findings written.
- 2026-11-30: synced the 7 issue bodies; committed `roadmap-issue-numbers.json`.
- 2026-11-30: board step in `sync.ts` (Status from acceptance, missing
  options, closed issue report) with tests; applied on the live board;
  `bun test scripts/roadmap` (20 pass) and `bun run check` pass.
- 2026-11-30: pushed, opened #358; CI green on `55335c9`.
