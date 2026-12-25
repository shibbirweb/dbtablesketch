# Part 3: Saving and versions

## Goal

A person knows where their diagram is and how to get an older state back.

## Read first

1. This plan's README and part 2's Handoff.
2. `docs/wiki/editor/saving.md`, `docs/plans/acceptance/02-diagrams-and-storage.md` (ticked ones).
3. The files the Code section names.

## Known facts

- Static mode saves in the browser, in a linked file (Chrome and Edge) or as a download; a server saves by itself.
- Look at the code for each promise about not losing work: autosave's times, what happens in a second tab, a linked file changed outside, a lost server, a crash. Say what the app does, not what one would hope.
- Run `bun scripts/ci/links.ts` and `bun scripts/ci/no-em-dash.ts` before each push, and link to the app by its full address (D6).
- Put cross-links to the new pages where Handoff says.
- Begin with the check runs of the branch's newest commit (the handover after `fcfac2aa`; its push cancels the run of the one before).

## Code

Files: `docs/wiki/editor/saving.md`, new `versions.md`, `large-diagrams.md`.

1. **Saving** in both modes, autosave, linked files (also in a folder that a cloud provider's program keeps in sync), recovery, conflicts, copies.
2. **Versions**: tag, view, compare, restore, delete.
3. **Large diagrams**: Optimized view, Memory and performance, working offline.

## Steps

1. `git pull` on `docs/user-docs`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- Each way to lose work that the app warns about is on the page with what to do.
- `bun test website scripts/ci` and `bun run check` pass.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- Every name of a menu, button and field was looked up in `i18n/`, not remembered.
- Tick this part in README Status and rewrite README Handoff.
