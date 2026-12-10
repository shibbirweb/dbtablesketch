# Part 3: Workstreams W6 to W10

## Goal

Add `findings.md` rows for W6 (roadmap checks), W7 (core protocol package), W8 (app and UI skeletons), W9 (website skeleton and Pages deploy), W10 (rulesets and settings), Criteria and New dependencies, `12-phase-0.md:262` to `:525`.

## Read first

- `README.md` (rules, the findings row format) and Handoff from part 2 (the next free ID).
- `docs/plans/12-phase-0.md` lines 262 to 525.
- `findings.md` (to continue its IDs and not repeat earlier rows).

## Known facts

- Part 1 checked the ruleset, default branch and merge settings for the done-when bullets; W10's rows add only what W10 promises beyond them.
- The website moved from Svelte to Next.js with Fumadocs on 2026-11-30 (D16), so W9 and the website row of New dependencies (`mdsvex`, `pagefind`, `shiki`) are expected drift.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `docs/phase-0-review`.
2. Follow the Code section; write each row as soon as its check is done (clean stop point: after the last W8 row).
3. `bun scripts/ci/no-em-dash.ts`, `bun run format:check`.
4. Tick this part in Status and rewrite Handoff, commit, push, wait for CI and fix what this part broke.

## Done when

- Every promise in W6 to W10, Criteria and New dependencies is in a row with evidence, Kind and Action.
- CI passes on the head commit.

## Review before ending

- Re-run two of the checks and compare with the rows.
- Tick this part in README Status and rewrite README Handoff.
