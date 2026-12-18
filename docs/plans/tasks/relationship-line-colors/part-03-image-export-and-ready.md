# Part 3: line colors in image export, ready

## Goal

PNG and SVG image export draw each line, its ends and its label in its color, in the Online docs style (the theme's token values) and in Print (the print palette), as `imageTableColor` does for tables (RL-13.3). Then the CHANGELOG line and the pull request ready.

## Read first

1. This plan's README (Rules, D2, D3, Handoff).
2. `docs/plans/acceptance/01-canvas-editor.md` RL-13.3; `03-import-export.md` the image export criteria.
3. `apps/web/src/lib/features/canvas-ui/image-export/svg-lines.ts` (`relationshipSvg`, `relationshipLabelSvg`, `colors.lineMuted`), `image-colors.ts` (`imageTableColor`), `diagram-svg.ts` and `diagram-svg.test.ts`.

## Known facts

1. Detailed by the adviser just before this part starts, from part 2's Handoff.

## Code

1. Detailed by the adviser just before this part starts, from part 2's Handoff.

## Steps

1. `git pull` on `feat/relationship-line-colors`; `bun install` if `bun.lock` changed.
2. Follow the Code section; the app's Vitest for the changed files and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the RL-13.3 tests pass, the CHANGELOG line is in, every check on the head commit passes and the pull request is ready.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters.
- Tick this part in README Status and rewrite README Handoff.
