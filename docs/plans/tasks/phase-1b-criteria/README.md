# phase-1b-criteria Acceptance criteria for Phase 1b (#650)

Milestone 0.2.0 (Phase 1b, server mode) has 20 features and no acceptance criteria yet. The acceptance README says criteria are written per phase, before the phase starts. This task writes numbered, testable criteria for every Phase 1b feature in `docs/plans/acceptance/`, following its README, and settles the decisions the server needs first: D3's other rows (the server's crates) and D6 (the app database), both in `docs/plans/04-decisions.md`. The two Phase 1b spikes are done: #306 (sqlparser-rs, D3's SQL DDL parsing row) and #307 (WASM sizes, D10 and D11).

The features, from `docs/plans/03-feature-scope.md` (Phase 1b):

- Core: CR-03 Rust core crate, CR-04 WASM build replacing the TypeScript core.
- Server: SV-01 to SV-09 (Axum server, Docker image, first-run setup, accounts, instance settings, server storage, SQLite or PostgreSQL, update check, source link).
- Accounts: AC-01, AC-02.
- Diagrams: DM-01 dashboard, DM-03 save and autosave, DM-05 settings, DM-07 launchpad, DM-08 name and description, DM-10 favorites, DM-11 diagram cards.
- Release and website: DR-05 release build, WS-07 download page; and the landing page's Self-host button and Docker quick start, which the owner moved to the Docker image (2026-12-12; WS-05.2 already waits for it).

The work is seven parts, one area each. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue phase-1b-criteria part N from docs/plans/tasks/phase-1b-criteria/README.md.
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
| Worktree | `worktrees/phase-1b-criteria` (the only feature worktree) | 2026-12-12 |
| Branch | `docs/phase-1b-criteria` from `origin/develop` at `e6c2010`; each part pulls it first | 2026-12-12 |
| Commits | `docs:[#650] summary` | 2026-12-12 |
| Pull request | #658 (draft; part 7 marks it ready) | 2026-12-12 |
| CI | every part | 2026-12-12 |
| Issues | #650 (PLAN-05, the task, milestone 0.2.0, created by the roadmap sync); part sub-issues #651 to #657 (label `part`); the feature issues are listed per part | 2026-12-12 |
| Criteria | written here, none ticked: every new criterion is `- [ ]` | 2026-12-12 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (commits, CI, end report line). This task changes docs only: no CHANGELOG line, nothing in `apps/`, `website/`, `crates/` or `packages/`, and `docs/wiki/` stays as it is.
- Commit only to `docs/phase-1b-criteria`, push only to it, after every commit, with this README's Status and Handoff staged in the commit that ends the part. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`, 29 runs) before writing that CI is green; RL-09.2 and PF-01.5 are known near-flakes, re-run them once (`gh run rerun <run> --failed`).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Criteria follow `docs/plans/acceptance/README.md`: a `## <ID> <name>` heading, a `Phase 1b.` line with a plan link, then `- [ ] <ID>.<n> ...` items, each one testable by an automated test that runs in CI (Rust `// AC: <ID>.<n>`, Vitest or Playwright `test("<ID>.<n> ...")`). One behavior per criterion; say what a test can check (a status code, a file, a count, a message), not a feeling. IDs never change; new numbers only.
- Write only the Phase 1b part of a feature. Where the inventory line names something a later phase brings (sharing, teams, AI, real-time, version history), leave it out and add one line under the criteria: `Later: <what> (<phase>, <feature ID>).` Never add plans, tiers or limits that gate a feature (AGENTS.md: all features free; optional limits are admin settings, off by default).
- Self-host means the Docker image with every feature (owner, 2026-12-12). Never describe the GitHub Pages copy as a way to self-host.
- Where the design preview (`/d/online-shop`) shows a behavior, the criterion matches it; for pages the preview does not have (the dashboard, setup, sign-in), follow `11-ui-architecture.md` and the app's existing components.
- A decision the part has to make: take the recommended option, record it in Decisions with its reason, and keep going (owner, 2026-12-11). Plan changes go into the relevant `docs/plans/` doc in the same part (`04-decisions.md`, `03-feature-scope.md`, `10-architecture.md`).
- Human-readable names, no em-dash characters in any file, temp files in `~/prefetch/dbtablesketch/phase-1b-criteria/`. Before committing run `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` (both must pass) and `bun scripts/ci/no-em-dash.ts`.

## Shared result files

None beyond the acceptance files and the decision docs each part names. Handoff carries the criteria count each part added, so part 7 can check the totals.

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-rust-core-and-wasm.md` | opus | #651 | CR-03 and CR-04 criteria in `07-platform.md`, from D3, D4, D10, D11 and the two spikes' recommendations |
| 2 | `part-02-server-and-accounts.md` | opus | #652 | SV-01 to SV-04 criteria in `07-platform.md`; D3's other rows decided |
| 3 | `part-03-server-settings-and-storage.md` | opus | #653 | SV-05 to SV-09 criteria in `07-platform.md`; D6 decided |
| 4 | `part-04-accounts-and-diagram-settings.md` | opus | #654 | AC-01, AC-02, DM-03, DM-05, DM-08 criteria in `02-diagrams-and-storage.md` |
| 5 | `part-05-dashboard-and-launchpad.md` | opus | #655 | DM-01, DM-07, DM-10, DM-11 criteria in `02-diagrams-and-storage.md` |
| 6 | `part-06-release-build-and-download.md` | opus | #656 | DR-05 and WS-07 criteria and the landing page's Self-host criterion in `08-distribution-website.md` |
| 7 | `part-07-status-and-checks.md` | sonnet | #657 | The status table rows and counts in `acceptance/README.md`, the checks, the pull request description, ready |

## Status

- [x] Plan drafted 2026-12-12.
- [x] Part 1 CR-03 and CR-04 (2026-12-12: CR-03.1 to CR-03.13, CR-04.1 to CR-04.12)
- [ ] Part 2 SV-01 to SV-04 and D3
- [ ] Part 3 SV-05 to SV-09 and D6
- [ ] Part 4 AC-01, AC-02, DM-03, DM-05, DM-08
- [ ] Part 5 DM-01, DM-07, DM-10, DM-11
- [ ] Part 6 DR-05, WS-07 and Self-host
- [ ] Part 7 Status table, counts, ready

## Decisions

- D1 (2026-12-12, adviser): a planning task PLAN-05 (#650) in `scripts/roadmap/config.ts`, created by the roadmap sync, as PLAN-04 was for Phase 0 and Phase 1 criteria. Reason: the commits need an issue, and task issues live in the sync's config.
- D2 (2026-12-12, adviser): one area per part, the server split in two (SV-01 to SV-04 with D3, SV-05 to SV-09 with D6). Reason: each part writes about 4 to 8 features' criteria, small enough for one session; the decisions sit with the features that need them.
- D3 (2026-12-12, adviser): parts 1 to 6 on Opus, part 7 on Sonnet. Reason: writing testable criteria and deciding crates is judgment; part 7 is counting and checks with exact steps.
- D4 (2026-12-12, adviser): later-phase pieces of a Phase 1b feature get a `Later:` line, not criteria. Reason: criteria for Phase 2 to 4 work would sit unticked through 0.2.0 and block its acceptance; the line keeps them on record.
- D5 (2026-12-12, part 1): the TypeScript core leaves the app build in CR-04 and stays in the repository only as the test reference (conformance suite, fixture comparisons), with no new features (CR-04.12, `09-core-interface.md`, Temporary TypeScript core). Reason: the app runs one core, while the Rust core still needs a reference to equal, which the fixture comparisons of CR-03 and CR-04.4 use.
- D6 (2026-12-12, part 1): CR-02.2, CR-05.2, PF-03.1 and PF-03.2 stay as they are (ticked, Phase 1); CR-04.3, CR-04.9 and CR-04.10 prove them again on the WASM core, and CR-04's intro line says so. Reason: rewording a ticked Phase 1 criterion would untick a finished Phase 1 feature for work that belongs to Phase 1b.
- D7 (2026-12-12, part 1): each part adds its own features' rows to the status table in `acceptance/README.md` (status `Not started`) and updates the status line counts, since `bun scripts/acceptance.ts` fails while a section has no row. Part 7 checks the rows and totals and rewrites the line under the Status heading. Reason: every part must pass that check before it commits.
- D8 (2026-12-12, part 1): two criteria beyond the Code list, both from the plan docs: CR-03.13 (protocol types generated with `ts-rs`, `09-core-interface.md`, Pieces) and CR-04.8 (the import worker's time limit, D3's spike #306 paragraph). Reason: both are decided behavior of CR-03 and CR-04 with no other criterion.

## Handoff

- Done: part 1. `docs/plans/acceptance/07-platform.md` has `## CR-03 Rust core crate` (CR-03.1 to CR-03.13, 13 criteria) and `## CR-04 Core compiled to WASM` (CR-04.1 to CR-04.12, 12 criteria), after CR-02, all unticked. `acceptance/README.md` has their two rows (`Phase 1b`, `Not started`) and the status line reads 0 / 155 features, 352 / 380 criteria. `09-core-interface.md`, Temporary TypeScript core, has a bullet for D5. `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check` and `bun scripts/ci/no-em-dash.ts` pass.
- Left: parts 2 to 7. Parts 2 to 6 add their own status table rows and counts (D7). Part 7 also updates the sentence under the status line ("Criteria exist for Phase 0 and Phase 1; ..."), which still names only Phase 0 and Phase 1.
- Decisions: D1 to D4 (plan), D5 to D8 (part 1).
- Criteria added: part 1, 25 (CR-03: 13, CR-04: 12).
- Files: `docs/plans/acceptance/07-platform.md`, `docs/plans/acceptance/README.md`, `docs/plans/09-core-interface.md`, this README.
- Pull request: #658 (draft).
- Open questions: none.
