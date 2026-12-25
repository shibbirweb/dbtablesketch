# Part 5: Order and checks

## Goal

The criteria fit together, and the adviser can write one plan after the other from them.

## Read first

1. This plan's README and part 4's Handoff.
2. Every criterion this branch adds (`git diff origin/develop -- docs/plans/acceptance`).
3. The files the Code section names.

## Known facts

- Phase 2 was built in tasks of 3 to 10 parts, two at a time, each on a branch of its own with files it does not share.
- This is the last part, so it waits: every check on the head commit has passed before `gh pr ready`. Merge `develop` in first (code mode is there since #1005, the docs view soon): `performance-budgets.json`, `acceptance/README.md` and `PROGRESS.md` may differ.
- New features without a roadmap issue (SV-10 to SV-12, AC-05, AC-06, TM-09, TM-10, RT-04 to RT-07 and what part 4 added) get theirs from the inventory by `scripts/roadmap/plan.ts`; the adviser runs the sync at the fold.
- Order the building so that two tasks can run at once without sharing files, and name for each task its rough number of parts (3 to 10) and the criteria.
- The spike-like unknowns (the time and memory of a live diagram of 2,000 tables on the server, RT-05's recorder in both cores) come early in their task, before screens.
- Begin with the check runs of the branch's newest commit (the handover after `8a730161`; its push cancels the run of the one before).

## Code

Files: this plan's README, `docs/plans/03-feature-scope.md`, `acceptance/README.md`, `scripts/roadmap/plan.ts` when it holds the features.

1. **Read them as one**: contradictions, the same thing under two IDs, a criterion no test can check, a right the matrix lacks.
2. **The order**: tasks with their criteria, what each needs, which two can run at once.
3. **What the owner may want to change**, as a list in Handoff with the choice made for each.
4. **The counts**, the roadmap's check, the description of the pull request.

## Steps

1. `git pull` on `docs/phase-3-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- `bun scripts/acceptance.ts` and the roadmap's check pass with every feature of Phase 3.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The order names every criterion once.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
