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

## Left

- Owner decisions: the 15 Status changes, reopening #1, #255 and #279, and
  adding the missing Phase 4b option for NV-10.
- If the owner wants it: a Status step in `sync.ts` with fake-gh tests.
- `bun test scripts/roadmap`, `bun run check`, push, pull request.

## Branch, pull request and CI

- Branch `chore/roadmap-issue-sync`, not pushed. No pull request yet.

## Update log

- 2026-11-30: findings written.
- 2026-11-30: synced the 7 issue bodies; committed `roadmap-issue-numbers.json`.
