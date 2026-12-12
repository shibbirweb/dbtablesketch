# Part 7: Status table, counts, ready

## Goal

Two moves the adviser decided (D40, D41) are made, the status table and count line in `docs/plans/acceptance/README.md` match the acceptance files for every Phase 1b feature, every check passes on the head commit, and pull request #658 has its description and is ready.

## Read first

- `README.md` (rules, Decisions D40 and D41 below the others, Handoff).
- `docs/plans/acceptance/08-distribution-website.md` line 91 (WS-02.4) and lines 115 to 128 (`## WS-07`, its last criterion WS-07.8 and its Later line).
- `docs/plans/acceptance/02-diagrams-and-storage.md` lines 90 to 100 (`## DM-11`, DM-11.1 to DM-11.5) and line 42 (DM-04.2).
- `docs/plans/acceptance/README.md` lines 100 to 104 (count line and the sentence under it) and the rows for WS-02, WS-07 and DM-11 (grep `^| \[WS-02\]`, `^| \[WS-07\]`, `^| \[DM-11\]`).

## Known facts

- (2026-12-12, adviser) WS-02 (Phase 1) has 3 of 3 criteria ticked and would be Accepted at `0.1.0-beta.1`, but part 6's WS-02.4 (a Phase 1b criterion) makes it 3 of 4 and blocks that. The Self-host button and Docker tab come with the download page, so they move to WS-07 as WS-07.9 (D40). WS-02.4 was never merged, so the number is free to drop on this branch.
- (2026-12-12, adviser) DM-04 (Phase 1) is done; its append into another diagram (DM-04.2) has no server criterion. Adding one to DM-04 would block DM-04's acceptance at the beta, so it goes to DM-11 as DM-11.6 (D41).

## Code

Files: `docs/plans/acceptance/08-distribution-website.md`, `docs/plans/acceptance/02-diagrams-and-storage.md`, `docs/plans/acceptance/README.md`, this plan's README; `~/prefetch/dbtablesketch/phase-1b-criteria/pr-body.md`.

1. In `08-distribution-website.md`, delete the WS-02.4 line (line 91). After WS-07.8 add, unticked:
   `- [ ] WS-07.9 Once a release has a Docker image (the release /download/ shows, WS-07.2), the landing page's hero has a Self-host button next to Open the app that opens /download/, and its quick start gains a Docker tab with WS-07.3's command from the same source and a Binaries tab that links /download/; a test builds the site with and without such a release and finds both, or neither and no link to /download/ anywhere (WS-02.1 stays true for 0.1.0).`
   Put the three `/download/` and the `WS-07.3`-style names in backticks as the file does. If any other line in the file or in `07-site.md` names WS-02.4, change it to WS-07.9 (`grep -rn "WS-02.4" docs/`).
2. In `02-diagrams-and-storage.md`, after DM-11.5 add, unticked:
   `- [ ] DM-11.6 On the server build, Make a copy can instead append the content into another of the user's server diagrams, chosen from a list of their diagrams; name clashes follow IM-03 (keep both or override), and the target diagram is saved through SV-06 as one new revision, as DM-04.2 does for local diagrams.`
3. In `acceptance/README.md`: WS-02's row back to 3 criteria; WS-07's row 9; DM-11's row 6. Check every Phase 1b feature has a row with `Phase 1b` and `Not started` (CR-03, CR-04, SV-01 to SV-09, AC-01, AC-02, DM-01, DM-03, DM-05, DM-07, DM-08, DM-10, DM-11, DR-05, WS-07: 20 features) and each row's criteria number equals the count in its file. Update the count line (features stay 175; criteria 536 plus 1, the moved one counts once: 537; ticked 352). Replace the sentence "Criteria exist for Phase 0 and Phase 1; later phases get theirs before they start." with "Criteria exist for Phase 0, Phase 1 and Phase 1b; later phases get theirs before they start."
4. Add D40 and D41 to the README's Decisions as written there (already present; only check they are), tick part 7, rewrite Handoff.
5. Checks: `bun scripts/acceptance.ts`, `bun scripts/roadmap/plan.ts --check`, `bun scripts/ci/no-em-dash.ts`, `bun scripts/ci/links.ts`, `bun .claude/skills/split-plan-skill/scripts/validate_plan.js docs/plans/tasks/phase-1b-criteria`.
6. After all 29 check runs on the head commit pass: write `pr-body.md` (what the pull request adds: criteria for the 20 Phase 1b features by file and ID range with counts, the decisions taken in `04-decisions.md` (D3 crates, D6 app database) and in plan docs, the planning task PLAN-05; a `Test plan` heading with plain bullets for the checks above and CI; no checkboxes, no closing keywords such as "Closes" or "Fixes"), then `gh pr edit 658 --body-file ~/prefetch/dbtablesketch/phase-1b-criteria/pr-body.md` and `gh pr ready 658`.

## Steps

1. `git pull` on `docs/phase-1b-criteria`.
2. Follow the Code section steps 1 to 5.
3. Commit (`docs:[#650] ...`) with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.
4. Code step 6.

## Done when

- When the status table and count line match the acceptance files, `bun scripts/acceptance.ts` and `bun scripts/roadmap/plan.ts --check` pass, every check on the head commit passes, and the pull request is ready.

## Review before ending

- `grep -rn "WS-02.4" docs/` finds nothing; `git diff origin/develop --stat` lists only docs and the two roadmap files from the plan commit.

- Tick this part in README Status and rewrite README Handoff.
