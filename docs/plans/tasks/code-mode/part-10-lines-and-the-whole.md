# Part 10: Lines and the whole

## Goal

Every way to write a `Ref` shows on the canvas as it should, and code mode is ready to merge.

## Read first

1. This plan's README and part 9's Handoff.
2. CM-12 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`), RL-10 and RL-13 in `docs/plans/acceptance/01-canvas-editor.md`.
3. The files the Code section names.

## Known facts

- Line ends, labels by name and colors exist on the canvas (RL-10, RL-13); this part proves them from the text and repairs what is missing.
- The app in English only; the Help menu and the shortcuts dialog list what the editor can do.

## Code

Files: `features/code-mode/`, `canvas-ui/` where a test shows a fault, the shortcuts dialog, `CHANGELOG.md`.

1. **CM-12.1 to CM-12.3** as fixtures and `code-mode-relationships.spec.ts` on both pages.
2. **The whole**: one long test on both builds and on `/draw` that writes a schema from nothing, edits it on the canvas, breaks and mends the text, undoes, saves, reloads and compares every byte.
3. **Shortcuts and Help** list the editor's keys; the CHANGELOG says what code mode does, and that files are now version 7.
4. **What is left over** in Handoff, for the fold: the criteria, the budgets, the choices the owner may change.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- Every open criterion of CM-01 to CM-12 has a passing test naming it, but for CM-11.2's snapshot link.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The existing pixel comparisons changed only where the switch is no longer disabled.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
