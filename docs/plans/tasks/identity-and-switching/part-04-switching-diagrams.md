# Part 4: Switching diagrams

## Goal

Another diagram is two clicks or a few letters away, and nothing unsaved is lost on the way.

## Read first

1. This plan's README and part 3's Handoff.
2. NV-08 in `docs/plans/acceptance/01-canvas-editor.md` (`grep -n`), PG-08.6, PG-08.7 and DM-03.6 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. The files the Code section names.

## Known facts

- Both lists of diagrams come from the storage adapter of the place (`diagram-place.ts`); opening another diagram makes a fresh editor (`{#key diagramId}`), and leaving one asks about unsaved changes already.
- The docs view may keep the editor alive under a layout (#1023, DC-01.3): switching must end it.

## Code

Files: `shell/menu-bar.svelte`, `commands/`, the command palette, `features/diagrams/`, `features/design-preview/`, `CHANGELOG.md`.

1. **The submenu**: up to 10, newest first, with the dialect, and All diagrams; read when it opens.
2. **The palette's group**, by name, without case.
3. **Leaving** as the editor does, with Cancel; a diagram open in another tab.
4. **Tests**: `switch-diagram.spec.ts` on both builds and the preview.
5. **The description** of the pull request.

## Steps

1. `git pull` on `feat/identity-and-switching`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.
5. Write the pull request description (test plan as plain bullets, the criteria now tested) and run `gh pr ready`.

## Done when

- NV-08.1 to NV-08.4 have tests on both builds.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Opening the File menu asks a server only when the submenu is opened.
- `gh pr ready` ran after the checks passed.
- Tick this part in README Status and rewrite README Handoff.
