# Part 4: On both pages

## Goal

The person finds the setting and reads the syntax.

## Read first

1. This plan's README and part 3's Handoff.
2. CM-13 and CM-14 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- `canvas-ui/diagram-settings-dialog-view.svelte` is shared by both pages; line notation is the nearest pattern.
- This is the last part: it waits for every check on the head commit, CodeQL too, before `gh pr ready`. No e2e result of parts 1 to 3 has been seen yet: read them first, and expect tests that count lines or read the whole code to meet the comment.
- DC-01.4 ("a save of 2,000 tables redraws the open docs in short steps") fails on slow runners until #1049 is on `develop`: merge develop in when it is, do not look for a cause here.
- The branch holds the commits of `docs/code-syntax-plan` and `docs/fold-code-and-docs` (the adviser's docs): leave them as they are, the adviser merges those first or with this.
- The setting's label is "Relationships in code", the choices "Separate" and "In the column", each with its example in the code font, and the hint names what stays a `Ref` line: a name, a color, a note, an action, more than one column, or a comment of its own.
- The dialog shows it for every dialect, on a server too, and a read-only diagram cannot change it.
- Begin with the check runs of the branch's newest commit (the handover after `81b7824e`; its push cancels the run of the one before).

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
