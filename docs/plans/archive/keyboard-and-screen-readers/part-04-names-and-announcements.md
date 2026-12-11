# Part 4: Names and announcements

## Goal

TH-04.3: accessible names for canvas objects and announced actions, with tests naming it.

## Read first

- `README.md` (rules, decisions) and the Handoff.
- `coverage.md` (its "For part 4" list).
- The files the Code section names, by line range.

## Known facts

- (2026-12-11, adviser) D6: lines stay out of the Tab order with no name (TH-04.3 reworded: "Tables, groups and notes on the canvas have accessible names"; lines are reached through their column's Edit link to, built in part 2). Nothing to build for lines.
- (2026-12-11, adviser) Every real change goes through `CoreSession.apply(label, operations, mergeKey)` (`state/core-session.svelte.ts`, re-find with `grep -n "async apply"`), and the `history` event keeps `undoLabel` and `redoLabel` (same file, `client.on("history", ...)`); `undo()` and `redo()` are there too. A nudge run shares one `mergeKey` (`commands/table-actions.svelte.ts`).
- (2026-12-11, adviser) Real announcements today: an `announcement` field on `TableActions`, `ColumnActions`, `RelationshipActions` and `IndexActions`, read by four `sr-only` `aria-live="polite"` paragraphs in `features/shell/diagram-editor.svelte` (`grep -n aria-live`). Column add says `messages.columnEditing.added(columnName, tableName)`, "Column <name> added to <table>".
- (2026-12-11, adviser) Preview: one `aria-live` paragraph (`preview-editor.svelte`, `diagram.announcement`); `PreviewDiagram.change(label, ...)` announces the undo label of every change, a nudge announces its label, `undo()` and `redo()` announce `Undone: <label>` and `Redone: <label>` (`features/design-preview/preview-diagram.svelte.ts`). The preview stays as it is.
- (2026-12-11, adviser) Part 2 left group and note wrappers `focusable: false`; the group header (`canvas-ui/group-region-view.svelte`) and the note (`canvas-ui/sticky-note.svelte`) carry their own `role="button"` and `aria-label` on both pages.

## Code

Files: `state/announcer.svelte.ts` and `announcer.svelte.test.ts` (new), `state/core-session.svelte.ts`, the four action classes in `commands/` (`table-actions`, `column-actions`, `relationship-actions`, `index-actions`), `features/shell/diagram-editor.svelte`, `features/canvas/flow-elements.ts` and its test, `i18n/en.ts`, `apps/web/tests/e2e/screen-reader-names.spec.ts` (new), `coverage.md`.

1. Table node role (real): in `flow-elements.ts`, every table node type (full, keys, compact, collapsed; find where `ariaLabel` is set) gets `ariaRole: "button"` and `domAttributes: { "aria-pressed": String(isSelected) }` (check Svelte Flow 2.0.3's `Node` type for the exact field names in `node_modules/@xyflow/svelte`), so `getByRole("button", { name: "Table users, ..." })` finds the table on both pages. Check the compact and collapsed labels are the same `messages.tableNodeLabel`. Vitest in `flow-elements.test.ts`: "TH-04.3 table nodes are buttons named by name, column count and relationship count".
2. `Announcer` (`state/announcer.svelte.ts`): `message = $state("")`, `say(message: string)`; the same message twice in a row must be read again (clear, then set it on the next microtask or frame); `setAnnouncerContext` and `useAnnouncer` like the other state classes. Vitest: says a message, repeats a repeated one.
3. `CoreSession`: takes the announcer (constructor or a setter, whichever the session's other dependencies use); after `apply` succeeds it says the label, but only once per `mergeKey` run (remember the last announced `mergeKey`; `null` always says); `undo()` says `messages.history.undone(label)` with the `undoLabel` read before the request, `redo()` `messages.history.redone(label)`, both only when there was a label. Add `history.undone` and `history.redone` to `i18n/en.ts` ("Undone: <label>", "Redone: <label>", the preview's wording). `applyImport` and `layOutDiagram` say their label too.
4. The four action classes keep their richer wording by calling `announcer.say(...)` after the apply (so "Column email added to users" wins over the plain undo label), and drop their own `announcement` fields; `diagram-editor.svelte` keeps one `sr-only` `aria-live="polite"` paragraph bound to `announcer.message`. Keep the existing e2e and Vitest tests that read those announcements green (grep for `announcement` in `tests/` and `*.test.ts`).
5. Vitest in `state/core-session.svelte.test.ts` (or `commands/`): "TH-04.3 an applied change is announced by its undo label", "TH-04.3 a nudge run is announced once", "TH-04.3 undo and redo are announced".
6. E2e `screen-reader-names.spec.ts`, both pages through `canvas-behavior-pages.ts`, each test its own page: "TH-04.3 a table is a button named by its name, column count and relationship count", "TH-04.3 groups and notes are named", "TH-04.3 adding a column announces Column <name> added to <table>", "TH-04.3 a rename, a nudge and undo are announced" (read the live region's text with a locator on `[aria-live=polite]` that holds the message; the preview's wording is the reference).
7. Fill Result in `coverage.md` for the TH-04.3 rows.

Local checks: `cd apps/web && bunx --bun vitest run src/lib/state src/lib/commands src/lib/features/canvas`, `bun run check`.

## Steps

1. `git pull` on `feat/keyboard-and-screen-readers`.
2. Follow the Code section; fill Result in `coverage.md` for the rows this part closes.
3. Local checks: the tests of the files changed and `bun run check` (never Playwright on the laptop).
4. Commit (`feat:[#262] ...` or `test:[#262] ...`), push, wait for CI on the commit and fix what this part broke.
5. Tick this part in Status, rewrite Handoff, commit and push.

## Done when

- The Goal's output exists with tests naming its criteria, and `coverage.md` Result is filled for its rows.
- CI passes on the head commit.

## Review before ending

- Re-read the criteria lines this part covers against the tests' titles.
- Tick this part in README Status and rewrite README Handoff.
