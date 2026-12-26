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
- **First the new tests of part 3**: `columns-identity.spec.ts`, `design-parity-identity.spec.ts` and `design-parity-dialect-change.spec.ts` had never run when part 3 ended. Read their results in the shards' logs and repair what failed, in a commit of its own.
- This is the last part: it waits until every check on the head commit has passed, then writes the description and runs `gh pr ready`. No AI names or trailers in it.
- Where things are: `features/shell/menu-bar.svelte` (File menu; copy `openSubmenu`, line 232, for the submenu's look), `features/canvas-ui/command-palette.svelte` and `command-palette-entries.ts` (shared; each page has its caller), `storage/diagram-place.ts` (`diagramPath`, `listPath`; write no address anywhere else, or `/draw` breaks), `storage.diagrams.list()` (used in `diagram-editor.svelte:1686`), `features/diagrams/diagram-list-state.svelte.ts` (the order newest first).
- Leaving: `beforeNavigate` in `diagram-editor.svelte:1509` asks already. Go to the other diagram with `goto(place.diagramPath(id))`, so that this one path decides on saving, asking and Cancel; add no second question. Check that Cancel leaves address, title and tab lock as they were, and that Back returns to the diagram before.
- The submenu and the palette leave the open diagram out. No other diagram: the submenu shows a short line and All diagrams. A list that cannot be read (server away) says so in the submenu, and the palette goes on without the group. A name typed quickly must not ask the server for each letter: the palette reads the list once when it opens.
- Read-only viewers, shared pages (`/s/<id>`), version previews and the playground (`/draw`): the playground lists this browser's diagrams; pages without the File menu's Open get no Switch diagram.
- The preview shows the submenu and the group from its samples with the same shared components, as the owner allowed (D2).
- JavaScript has about 1,850 bytes left of `totalGzipBytes` 830,000 in `performance-budgets.json`. Load the submenu's content when it opens; when it still does not fit, raise the limit by what is needed, at most to 834,000, with the numbers in Handoff. `firstLoadGzipBytes` stays.
- Titles of diagrams can be long or empty, and right-to-left: cut them in the menu as the diagram list does. Two diagrams may have the same name: the time beside the dialect tells them apart, when the list shows one.
- Write in the description that the design preview's dialect menu now has SQL Server (D7), since the owner looks at that page.
- Begin with the check runs of the branch's newest commit (the handover after `8e41fbf2`; its push cancels the run of the one before).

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
