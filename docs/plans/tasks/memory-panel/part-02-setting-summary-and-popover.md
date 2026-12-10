# Part 2: Setting, summary and popover

## Goal

View > Memory and performance as a checked item remembered with the layout (D3), the status bar summary (core memory and frame rate) through a new optional snippet only the real editor passes, and the popover with every metric, "not available in this browser" where a number is null (PF-02.1, PF-02.2 in the UI). The warning is part 3.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- Handoff from part 1; `docs/plans/04-decisions.md` D12; `docs/plans/11-ui-architecture.md` around line 135 (status bar).
- The files the Code section names, by line range.

## Known facts

- None yet; the adviser adds them with the Code section.

## Code

To be written just before this part starts.

## Steps

1. `git pull` on `feat/memory-panel`.
2. Follow the Code section.
3. Local checks: the part's unit tests and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#257] ...` or `test:[#257] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
