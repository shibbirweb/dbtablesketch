# Part 2: The link that holds a diagram

## Goal

The static build shares a diagram with nothing but a link.

## Read first

1. This plan's README and part 1's Handoff.
2. PG-07.1, PG-07.2 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`), SH-01.9 in `docs/plans/acceptance/05-sharing-teams.md`, PG-04 for links.
3. The files the Code section names.

## Known facts

- `#ddl=` and its like are read by the start page (`start-page-arrival.svelte.ts`, `docs/plans/archive/links-and-tools/README.md`); `share-menu.svelte` and `share-link.ts` are the server's Share.
- A compressed text can grow a thousandfold when it is read: the reader stops at a size.
- Code mode is on `develop`: a diagram's document can hold its DBML text (`dbml_text`), which counts in the link's 64000 characters. A snapshot is the document as it is, text included; `CodeActions.copyLink` (`features/code-mode/code-actions.ts`) already offers Save to file for a DBML link that is too long, and `dbml-link.ts` has the same limit.
- `copy-text.ts` in `features/sharing/` copies and says so, with the way around a refused clipboard; the first load is about 165,000 of 190,000 bytes.
- The docs view (#1023) is merged soon and touches `diagram-editor.svelte`, `editor-top-bar.svelte` and `menu-bar.svelte`: few lines there.
- Begin with the check runs of the branch's newest commit (the handover after `47a2b933`; its push cancels the run of the one before).

## Code

Files: `features/sharing/` (`snapshot-link.ts`, `snapshot-dialog.svelte` new), `features/diagrams/`, `shell/`, `features/design-preview/`.

1. **Writing and reading** the link, with a round trip over the shared fixtures, a cut or changed link, and a limit on what it may unpack to.
2. **Share in static mode**: a button that opens the dialog with the link and Copy; too large says so and offers Save as > Download.
3. **Opening** one makes a new diagram that is not saved yet; the hash goes from the address.
4. **Tests**: `snapshot-link.spec.ts` on the static build and the preview, the clipboard, 64000 characters, and what browsers take (D22's open point).

## Steps

1. `git pull` on `feat/snapshot-links`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- PG-07.1, PG-07.2 and SH-01.9 have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- No request carries any part of the link.
- Tick this part in README Status and rewrite README Handoff.
