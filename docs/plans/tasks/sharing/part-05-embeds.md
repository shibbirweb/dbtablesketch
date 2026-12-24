# Part 5: Embeds

## Goal

A public diagram shows inside any web page, and nothing else of the app can.

## Read first

1. This plan's README and part 4's Handoff.
2. SH-03 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The page reuses part 3's view and its saves; the headers are there since part 2.
- Storage and cookies can be blocked in a frame of another site: reading a preference may throw.
- The first load has 342 bytes left (209,658 of 210,000), and every new route adds its name to it: when the embed's route does not fit, first look for something the first load does not need, and only then raise the budget, with the numbers in Handoff.
- The embed is one more visitor's page: it takes no words from `share-messages.ts`, and the dialog that makes the snippet takes none from `sharing-messages.ts`.
- A frame can be a few hundred pixels wide and high: the bar stays usable at 300 by 200, and the diagram is fitted to the frame when it opens.

## Code

Files: `apps/web/src/routes/embed/[shareId]/` (new), `features/sharing/` (`embed-bar.svelte`, `embed-dialog.svelte`, `embed-snippet.ts` new), `features/design-preview/`.

1. **The embed page** (SH-03.2) with its bar; the theme follows the visitor's system; no session request at all (SH-03.5).
2. **The dialog**: a preview and the snippet, its title escaped; Docs is left out until the docs view exists.
3. **Full screen** by the frame's own permission; the button is hidden where it is not allowed.
4. **Tests**: `sharing-embed.spec.ts` with a page on another origin that frames three addresses (SH-03.4), blocked cookies, the saves and the end of sharing (SH-03.6, SH-03.7).

## Steps

1. `git pull` on `feat/sharing`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-03.1 (Canvas), SH-03.2 and SH-03.4 to SH-03.7 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The embed works with every cookie blocked.
- Tick this part in README Status and rewrite README Handoff.
