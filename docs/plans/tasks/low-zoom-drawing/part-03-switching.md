# Part 3: Switching

## Goal

Below the measured cut-off, when more tables are in view than the budgets file sets, Svelte Flow holds no table nodes and the part 2 layer draws them; click selects, double-click zooms to the table, drag pans (D3); above the cut-off the nodes come back.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 2; `measurements.md`; D3.
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/low-zoom-drawing`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#256] ...` or `test:[#256] ...`), push, wait for CI on the commit (the `performance` job too) and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with its tests.
- PF-01.4 and PF-01.5 still pass; CI passes on the head commit.

## Review before ending

- Re-read D3 and D11 against what was built.
- Tick this part in README Status and rewrite README Handoff.
