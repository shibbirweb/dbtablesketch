# Part 4: On both pages

## Goal

The person finds the setting and reads the syntax.

## Read first

1. This plan's README and part 3's Handoff.
2. CM-13 and CM-14 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `canvas-ui/diagram-settings-dialog-view.svelte` is shared by both pages; line notation is the nearest pattern.

## Code

Files: `features/canvas-ui/diagram-settings*`, `features/diagrams/diagram-settings-values.ts`, `features/design-preview/`, `i18n/en.ts`, `apps/web/tests/e2e/code-mode-syntax.spec.ts`, `CHANGELOG.md`.

1. **Relationships in code** with the two choices, an example for each and the hint about what stays a `Ref`; disabled with the message while the code has errors.
2. **The preview** does the same with its own code document.
3. **Tests** on both pages: apply each choice, undo, reload; the comment on an empty and a drawn diagram; axe, 360 px, both themes.
4. **Two lines in CHANGELOG** and the description of the pull request.

## Steps

1. `git pull` on `feat/code-syntax`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- CM-13.1, CM-13.4 and CM-14.1 have tests on both pages.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Tests that read the whole code of a new diagram know the comment.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
