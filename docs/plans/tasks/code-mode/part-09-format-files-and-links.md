# Part 9: Format, files and links

## Goal

The text is formatted, filled by imports, downloaded and shared as a link.

## Read first

1. This plan's README and part 8's Handoff.
2. CM-08 to CM-11 in `docs/plans/acceptance/04-code-mode.md` (`grep -n`), PG-04 in `docs/plans/acceptance/02-diagrams-and-storage.md`.
3. The files the Code section names.

## Known facts

- `#dbml=` links open since #975, with their rules for a bare `&` and `?driver=`; `docs/plans/archive/links-and-tools/README.md` has them.
- Export > DBML writes the writer's output through `core.wasm` today.
- Snapshot links (PG-07) do not exist yet: CM-11.2's message offers Save to file alone until they do, and the fold says so.
- `core.wasm` is at 446,458 of 450,000 bytes and all JavaScript at 768,681 of 770,000: what this part adds to the core has to be small, and either budget rises only by its rule with the numbers in Handoff. All four WebAssembly modules stay under 2,000,000.
- The snapshot links' plan comes after this task, so CM-11.2 offers Save to file alone; its last part adds the snapshot link.
- Sharing's `copy-text.ts` (on the docs view's branch) and `share-link.ts` copy and say so, with the way around a refused clipboard.
- Begin with the check runs of the branch's newest commit (the handover after `ef55bd23`; its push cancels the run of the one before).

## Code

Files: `features/code-mode/`, `canvas-ui/export-dialog/`, `commands/`, `crates/dbtablesketch-core/src/export/dbml_exporter.rs`, `features/design-preview/`.

1. **Format**: Shift+Alt+F, the button and the palette, as one step of the editor's undo; disabled with its sentence while there are errors.
2. **Import in Split** (CM-09.3): text and canvas at once, one undo for both.
3. **Export DBML** gives the text as the editor shows it (CM-10.1), brought up to date first; the editor's Download does the same and says how many errors there are (CM-10.2).
4. **Copy DBML link** (CM-11): the link, its limit of 64000 characters, and a test that its text reaches no server.
5. **Tests**: `code-mode-files.spec.ts` on both pages, the link on both builds.

## Steps

1. `git pull` on `feat/code-mode`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- CM-08.2, CM-09.3, CM-10.1, CM-10.2, CM-11.1, CM-11.3 and CM-11.2 but for snapshot links have their tests.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A file and a link hold the comments.
- Tick this part in README Status and rewrite README Handoff.
