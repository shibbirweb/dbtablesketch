# Close a diagram (PG-08.7)

Worktree progress for Next up 1 in `PROGRESS.md`: a way back from the
editor to the diagram list. Issue #247 (PG-08).

- **Branch:** `feat/close-diagram` (from `develop` at `6891eeb`)
- **Pull request:** not opened yet
- **CI:** not run yet

## Done

- `file.close` in the `CommandRegistry` (`commands/editor-commands.ts`,
  label "Close", no shortcut since Ctrl/Cmd+W closes the browser tab). The
  File menu shows it last, after Diagram settings (`menu-bar.svelte`). It
  runs `goto(resolve("/"))` through a `closeDiagram` dependency, the same
  navigation as the logo, so both go through the one `beforeNavigate` leave
  guard and its dialog in `diagram-editor.svelte`.
- The leave dialog (`leave-without-saving-dialog.svelte`) now reads
  "Save changes before leaving?" with Cancel, Don't save and Save (was Stay,
  Leave without saving, Save and leave). One dialog for PG-08.4 and
  PG-08.7; the PG-08.4 tests use the new names and still pass.
- The top bar logo has a tooltip (the shared `Tooltip` from
  `@dbtablesketch/ui`, its first use in the app) on hover and keyboard
  focus. It is rendered in the header (`portalProps={{ disabled: true }}`),
  since a tooltip portaled to the body sits outside every landmark and fails
  axe's `region` rule. The accessible name is unchanged.
- Leaving closes the core session and the tab lock: the editor's
  `onDestroy` runs on any navigation to `/`. The PG-08.7 "every change
  saved" tests check it by opening the diagram again in the same tab: it is
  editable, not read-only.
- Tests (`apps/web/tests/e2e/unsaved-changes-and-tabs.spec.ts`, describe
  "close a diagram"): for File > Close and for the logo, unsaved changes
  (Cancel stays with the changes kept, Save saves and the list shows the
  saved diagram), Don't save (the list shows the old name) and no unsaved
  changes (the list opens at once); the tooltip on hover and focus with an
  axe check; Close is the last File menu item.
- PG-08.6's test now waits for the File menu to finish closing before axe
  runs; under parallel load axe found the closing menu's wrapper
  (`region`).
- Fixed a race the full suite hit about half the time ("Discard drops the
  recovered changes"): `discardRecoveryDraft` hid the offer before the draft
  left IndexedDB, so a reload right after Discard offered it again. It now
  removes the draft first (`diagram-storage-controller.svelte.ts`); 12 of 12
  repeated runs pass.
- Docs: `docs/wiki/editor/saving.md` (new section "Go back to the list of
  your diagrams", new button names); `CHANGELOG.md` under Unreleased.

## Left

- The adviser ticks PG-08.7 in `acceptance/02-diagrams-and-storage.md`
  when folding this file.

## Decisions

- The tooltip text reuses `messages.backToDiagrams` ("Back to your
  diagrams"), the link's accessible name, so the visible text and the name
  match (WCAG 2.5.3) and there is one string.
- Close sits at the end of the File menu's last group, after Diagram
  settings, as NV-05 lists it last.

## Notes for the adviser

- `docs/wiki/editor/saving.md`'s opening section still says relationships
  and column editing are not built; another task's docs.

## Update log

- 2026-12-02: built File > Close, the logo tooltip and the Save / Don't
  save / Cancel dialog with PG-08.7 tests and docs; branch not pushed yet.
