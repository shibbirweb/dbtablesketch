# Part 3: The shared view

## Goal

Anyone with the link looks at the diagram, sees the owner's saves, and can change nothing.

## Read first

1. This plan's README and part 2's Handoff.
2. SH-01.5, SH-01.6, SH-03.6 and SH-03.7 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), the Routes table in `docs/plans/11-ui-architecture.md`.
3. The files the Code section names.

## Known facts

- `shell/read-only-canvas.svelte` and `version-history/version-page.svelte` are a read-only diagram in a session of its own; `editor-state-page.svelte` is the page for a diagram that does not open.
- `document.replace` puts a new document into an open session; the viewport and selection are the page's own state.
- Static builds have no server: `/s/` there shows the not found page.
- `read-only-canvas.svelte` has the inspector and what a version page needs; since #994 a table shows its schema before its name and its checks, in the read-only view too.
- A diagram's document can hold its DBML text (`dbml_text`, format version 7, on the code mode branch): the shared view does not show it.
- A document of a newer format than the app cannot be drawn: say so in the page's own words, as a version page does.
- The first load has under 1,000 bytes left: the route's own code loads with the route, and nothing of `features/sharing/` may be imported by the editor's or the dashboard's first load. Build the WebAssembly modules first (Handoff, Local checks).

## Code

Files: `apps/web/src/routes/s/[shareId]/` (new), `features/sharing/` (new: `shared-view.svelte`, `shared-diagram.svelte.ts`), `lib/server-api/sharing-client.ts` (new), `features/design-preview/`, `i18n/sharing-messages.ts` (new).

1. **The page**: the diagram's name, the canvas with the minimap, zoom, fit, selection and the inspector without inputs; no menu bar, toolbar, Share or save state. Docs has no entry until the docs view exists.
2. **Open in editor** for the owner only, asked for after the diagram shows, and never by the embed.
3. **Saves** (SH-03.6): a state class with a clock that can be faked; 30 seconds while visible, at once when shown again, nothing while hidden; a failed request changes nothing on the page and is tried at the next turn.
4. **Not shared** (SH-03.7) when it opens and when it ends while open.
5. **The design preview** shows it with a sample.
6. **Tests**: `sharing-shared-view.spec.ts` on the server build signed out and with two users, the steps of the read-only canvas on both pages, axe in both themes, 360 px.

## Steps

1. `git pull` on `feat/sharing`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-01.5 and SH-01.6 have their tests, SH-03.6 and SH-03.7 theirs for the view.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Reading a shared diagram sends no request that needs a session but the one for Open in editor.
- Tick this part in README Status and rewrite README Handoff.
