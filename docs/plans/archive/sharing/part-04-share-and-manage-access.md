# Part 4: Share and Manage access

## Goal

The owner decides who can look, from the editor, and sees it everywhere at once.

## Read first

1. This plan's README and part 3's Handoff.
2. SH-02 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), DM-09 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The top bar is `shell/editor-top-bar.svelte`, shared by both pages; Save to account's button is the pattern for one that a place has or has not.
- Diagram settings is one dialog on both pages (`canvas-ui/`), and its Apply is one undo step of the document; the dashboard's card is `dashboard/diagram-card.svelte`.
- All JavaScript is at 599,226 of 600,000 (gzip): this part raises that budget, by the measured size plus a little, with the numbers in Handoff and in the comment of `performance-budgets.json`. The first load keeps 210,000: 793 bytes are left for the Share button and the badge, so the menu, the dialog and their words load when first opened.
- The code mode session changes the same top bar later (its view switch): keep the Share button a component of its own with one line in `editor-top-bar.svelte`.
- `/s/` works on this branch only while a diagram is public by a request; this part is where the owner first can, so the CHANGELOG line comes here.
- An owner who saves while the diagram is public changes what visitors see at once: Manage access says so in its words for Public.

## Code

Files: `features/sharing/` (`share-menu.svelte`, `manage-access-dialog.svelte`, `diagram-access.svelte.ts` new), `shell/editor-top-bar.svelte`, `shell/diagram-editor.svelte`, the Diagram settings dialog, `features/dashboard/`, `commands/`, `features/design-preview/`.

1. **`DiagramAccess`**: visibility and share id of the open diagram, set at once and put back with a toast when the request fails.
2. **The menu**: Manage access, Copy link; Copy as Markdown and Embed come with parts 5 and 6, so they are not listed until then. Disabled entries say why.
3. **Manage access**: the two choices as a radio group, the link with Copy, New link with its question.
4. **The badge** (DM-09.1, DM-09.2) and the card's words (DM-09.3).
5. **View access** in Diagram settings (SH-02.5): no undo step, no unsaved mark.
6. A draft that is not on the server yet, a diagram opened by no one signed in and the playground have no Share.
7. **Tests**: `sharing-manage-access.spec.ts` on both pages, the clipboard, the failing request, the keyboard, axe.

## Steps

1. `git pull` on `feat/sharing`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-02.2 to SH-02.6 and DM-09.1 to DM-09.3 have their tests, SH-02.1 for the two entries.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The dashboard loads no document for the badge.
- Tick this part in README Status and rewrite README Handoff.
