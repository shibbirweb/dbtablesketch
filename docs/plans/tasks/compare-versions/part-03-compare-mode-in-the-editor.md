# Part 3: Compare mode in the editor

## Goal

The real editor compares a version with the open diagram and comes back untouched (VH-05.2 to VH-05.4).

## Read first

1. This plan's README and part 2's Handoff.
2. VH-05, VH-02.3 and VH-03.1 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The Handoff of the version history plan.
4. The files the Code section names.

## Known facts

- `session.serialize({ markSaved: false })` gives the open document with its unsaved changes; a read-only document refuses it, so its stored bytes are used.
- The version's page has a core session of its own and no open diagram: it goes to the editor by an address, as Restore does with `?restore=` (`version-addresses.ts`, `takeVersionIdToRestore`).
- Locating an object is `locateTable` and the viewport's `centerOn` (CV-08.1).
- Part 2 built `compare/compare-mode.svelte`, the whole screen with its session, bar, steps and Escape; there is no `compare-state.svelte.ts`. This part gives it the two files, their names and `onExit`, and hides the editor behind it (Handoff says how the design preview does).
- `diagram-editor.svelte` already asks about a version from the address (`takeVersionIdToRestore`, `askToRestore`, and what they wait for): Compare from a version's page goes the same way, but needs no editing here.
- The editor behind keeps running: check that a core restart, "Edit here" in another tab, a revision conflict and the leave guard still reach the person while compare mode is open, and that its keys, paste and file drops do nothing.
- `core.wasm` has 787 bytes left: this part changes no Rust.

## Code

Files: `features/version-history/compare/compare-mode.svelte` and `compare-state.svelte.ts` (new), `diagram-editor.svelte`, `history-panel.svelte`, `version-row.svelte`, `version-bar.svelte`, `version-addresses.ts`.

1. **Opening**: Compare with current in a version's menu and on its page (`/d/<id>?compare=<version id>`). The version is the older side, the open document with its unsaved changes the newer one. It works in a tab that may not edit.
2. **Compare mode** takes the canvas's place, in a session of its own (D3); the editor's stays open behind it. The panels and the menus that edit are not there, and no shortcut edits, saves or undoes. Autosave of the document behind goes on as it was, without saying so on the canvas.
3. **Previous and Next** (VH-05.3) in the order of the answer, each located and named to a screen reader, removed ones too; they go round at the ends.
4. **Leaving** (VH-05.4): Exit compare and Escape bring back the document, its history, its save state, the view, the selection and the open panel. A document changed meanwhile by another tab's take-over, or a core restart, leaves compare mode with a word.
5. **Nothing changed** says so in the bar. A version that is gone or cannot be read says why and opens nothing.
6. **Tests**: `version-compare.spec.ts` on both builds for VH-05.2 to VH-05.4, VH-02.3 and VH-03.1 with Compare with current; `design-parity-version-compare.spec.ts` for the online shop pair in both themes; memory: both sessions are closed when leaving.

## Steps

1. `git pull` on `feat/compare-versions`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- VH-05.2 to VH-05.4 have tests, and VH-02.3 and VH-03.1 are whole.
- After compare mode the document serializes as before.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; compare mode is not in the first load.
- Tick this part in README Status and rewrite README Handoff.
