# Part 2: Workstreams W1 to W5

## Goal

Add `findings.md` rows for W1 (repository and community files), W2 (workspaces and skeletons), W3 (CI with gate jobs), W4 (version script and changelog) and W5 (acceptance check), `12-phase-0.md:102` to `:261`. W6 onwards is part 3.

## Read first

- `README.md` (rules, the findings row format) and Handoff from part 1 (the next free ID).
- `docs/plans/12-phase-0.md` lines 102 to 261.
- `findings.md` (to continue its IDs and not repeat part 1's rows).

## Known facts

- Part 1's rows cover the done-when bullets, W0 and Runtimes; do not repeat them.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `docs/phase-0-review`.
2. Follow the Code section; write each row as soon as its check is done (clean stop point: after the last W3 row).
3. `bun scripts/ci/no-em-dash.ts`, `bun run format:check`.
4. Tick this part in Status and rewrite Handoff, commit, push, wait for CI and fix what this part broke.

## Done when

- Every promise in W1 to W5 (each file, folder, script, job and rule the sections name) is in a row with evidence, Kind and Action.
- CI passes on the head commit.

## Review before ending

- Re-run two of the checks and compare with the rows.
- Tick this part in README Status and rewrite README Handoff.
