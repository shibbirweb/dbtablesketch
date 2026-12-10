# Part 2: Rectangles layer

## Goal

A `<canvas>` layer that draws the tables in view as plain colored rectangles, and the relationships as hairlines between table centres, from the light index (`DiagramIndex`) under the current viewport, with its geometry in a tested module; not switched on yet (part 3).

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `measurements.md` and Handoff from part 1; D11 and D3.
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
