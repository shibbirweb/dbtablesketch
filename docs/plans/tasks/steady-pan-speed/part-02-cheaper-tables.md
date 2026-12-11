# Part 2: Cheaper tables

## Goal

The name-only table below 25% mounts and paints less, as `findings.md` "For part 2" lists, measured on CI, with the pixels at 10% and 25% unchanged.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `findings.md`: the table rows and "For part 2".
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) The adviser adds facts here from part 1 just before this part.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `fix/steady-pan-speed`.
2. Follow the Code section, one candidate per commit (`fix:[#617] ...`), each pushed and measured on CI; revert one that does not help.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Fill Result in `findings.md` for each candidate tried, with the commit and run id.
5. Tick this part in Status, rewrite Handoff, commit and push; wait for CI on the head commit and fix what this part broke.

## Done when

- Each "For part 2" candidate is kept with a measured saving or reverted, with its Result in `findings.md`.
- The parity shards and every e2e shard pass on the head commit.

## Review before ending

- `git diff origin/develop -- performance-budgets.json` is empty.
- Tick this part in README Status and rewrite README Handoff.
