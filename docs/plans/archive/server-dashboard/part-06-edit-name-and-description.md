# Part 6: Edit the name and description

## Goal

Edit in the card menu opens a dialog with the name and description; Save loads the diagram, changes both through the core and saves with SV-06.3, and the card shows them without a reload; a 409 says "This diagram was changed elsewhere. Reload the dashboard and try again."; an empty name keeps Save (and Diagram settings' Apply) disabled with "A diagram needs a name."; long names are cut with an ellipsis on the card and in the editor's top bar with the full name in a tooltip; the description shows two lines at most with a tooltip, and nothing when empty (DM-08.1 to DM-08.5).

## Read first

1. This plan's README (Rules, Decisions D1 and D2, Handoff: what part 5 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-08.1 to DM-08.5.
3. `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-card.svelte, diagram-card-menu.svelte, dashboard-state.svelte.ts}`, `apps/web/src/lib/storage/server-storage.ts` (`listDashboard`, `load`, `save`, `revisionOf`, the 409 `conflict` error), `apps/web/src/lib/features/diagrams/create-new-diagram.ts` (a core session started from `/`, the pattern), `startSession` in `apps/web/src/routes/+page.svelte`, `apps/web/src/lib/features/diagrams/rename-diagram-dialog.svelte` (the static rename dialog, the look to copy), `apps/web/src/lib/features/shell/editor-top-bar.svelte` (the `h1[data-testid=editor-title]`), `apps/web/tests/server/dashboard-pages.ts`.

## Known facts

1. Checked 2026-12-17: `GET /api/diagrams` already answers each diagram's stored `revision` (`DiagramListItemBody`), but `DashboardDiagram` drops it. `ServerStorage.load(diagramId)` remembers the revision it read and `save(diagramId, bytes)` sends it as `base_revision`; a newer stored revision answers 409 `revision_conflict`, thrown as `StorageError` with `problem === "conflict"`.
2. The core renames a diagram and changes its description with one operation: `{ op: "diagram.update", set: { name, description } }` (`DiagramUpdateOperation`); `make-diagram-copy.ts` uses it. Since part 2 both cores refuse a name that is blank after trimming (DM-08.3's core half, already tested).
3. `+page.svelte` has `startSession()` (a `CoreSession` on a new core worker); `createNewDiagram` shows the open, apply, serialize, `close()` in `finally` pattern.
4. D2 (in this README's Decisions): the Diagram settings half of DM-08.3 (Apply disabled with "A diagram needs a name.") is done by the diagram-settings task (#801, its part 2), which rebuilds that dialog; this part does not touch `diagram-settings-dialog.svelte`. DM-08.3 is ticked by whichever fold lands second.
5. The card's name is `h3.truncate[data-diagram-name]` and its description `p.truncate[data-diagram-description]` (one line; only when not empty). The UI package has `tooltip` (`Root`, `Trigger`, `Content`, `Provider`), `dialog`, `input`, `label`; no textarea: use a native `textarea` with the `Input` component's classes.
6. The design preview's top bar is the owner's reference: check whether its name is cut and has a tooltip. Add the tooltip to the real `editor-top-bar.svelte` either way (DM-08.4), never change the preview; when the preview has none, write that difference in Handoff's Open questions for the owner.

## Code

Files: `apps/web/src/lib/storage/server-storage.{ts,test.ts}` (the list's `revision`), new `apps/web/src/lib/features/dashboard/{edit-diagram-dialog.svelte, edit-diagram-details.ts, edit-diagram-details.test.ts}`, `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, diagram-card.svelte}`, `apps/web/src/routes/+page.svelte` (passes `startSession` to `DashboardPage`), `apps/web/src/lib/features/shell/editor-top-bar.svelte` (the name's tooltip), `apps/web/src/lib/i18n/en.ts`, new `apps/web/tests/server/dashboard-edit.spec.ts`, this README.

1. `DashboardDiagram.revision: number` from the list's `revision` (a Vitest in `server-storage.test.ts` reads it).
2. `edit-diagram-details.ts`: `editDiagramDetails({ storage, startSession, diagram, diagramName, description }): Promise<DashboardDiagram>`:
   - `const bytes = await storage.load(diagram.id)`; if `storage.revisionOf(diagram.id) !== diagram.revision` throw `new StorageError("conflict", ...)` before anything is saved (the diagram changed since the dashboard loaded; DM-08.2).
   - `session.open(bytes)`, `session.apply("Edit diagram", [{ op: "diagram.update", set: { name: diagramName.trim(), description } }])`, `session.serialize()`, `session.close()` in `finally`.
   - `await storage.save(diagram.id, changedBytes)` (a 409 here is also `conflict`), then return `{ ...diagram, name, description, revision: storage.revisionOf(diagram.id) ?? diagram.revision, editedAt: new Date().toISOString() }`.
   - Vitest with a fake storage and a fake session: a revision mismatch throws `conflict` and calls neither `apply` nor `save`; the happy path applies one `diagram.update` with the trimmed name and saves once.
3. `edit-diagram-dialog.svelte` (props `diagram: DashboardDiagram | null`, `onClose`, `onSave: (diagramName, description) => Promise<void>`): a `Dialog` titled "Edit diagram" with a Name `Input` and a Description `textarea` (3 rows), filled from the diagram each time it opens; Save (`type="submit"`) disabled while `diagramName.trim() === ""` or saving, and then `p[id=...][data-name-problem]` "A diagram needs a name." under the field (`aria-invalid` and `aria-describedby` on the input); Cancel closes. On a `conflict` error the dialog stays open with `div[role=alert]` "This diagram was changed elsewhere. Reload the dashboard and try again." and nothing saved; any other failure shows `describeStorageProblem(problem, true)` the same way. Look: the static `rename-diagram-dialog.svelte`.
4. `dashboard-page.svelte`: new prop `startSession: () => Promise<CoreSession>`; `let diagramToEdit = $state<DashboardDiagram | null>(null)`; cards get `onEdit={(diagram) => (diagramToEdit = diagram)}` (the menu's Edit item stops being disabled); `onSave` calls `editDiagramDetails(...)`, then `dashboard.replace(updated)` and closes, so the card shows the new name and description at once (DM-08.1). `+page.svelte` passes its `startSession`.
5. Card, DM-08.4 and DM-08.5 (`diagram-card.svelte`): the name stays one truncated line, wrapped in a `Tooltip` whose content is the full name; the description becomes `line-clamp-2` (two lines, then an ellipsis) with the full text in a `Tooltip`; an empty description renders no element. The tooltips' triggers must not break the card link (the link stays one `<a>`; put the tooltip trigger on the text inside it with `child` snippets, or use the trigger as the text element). Card `TooltipProvider` once in `dashboard-page.svelte` if the layout has none.
6. Top bar (DM-08.4): `editor-top-bar.svelte`'s `h1` keeps `truncate` and gets a `Tooltip` with the full name (both builds).
7. `tests/server/dashboard-edit.spec.ts` (each test its own server):
   - `DM-08.1 Edit changes the name and description, and the card shows them without a reload`: one diagram; menu > Edit: the dialog has its name and description; change both; Save: the dialog closes, the card shows the new ones; count `GET /api/diagrams` from before Save: none; after a reload the card still shows them; opening the diagram shows the new name in the top bar.
   - `DM-08.2 a diagram changed elsewhere is refused with a message and nothing is saved`: load `/`; then save the diagram through the API (`GET` it, `PUT` with its `base_revision`, a changed name "Changed elsewhere"); in the page Edit > new name > Save: the alert text shows, the dialog stays; after a reload the card shows "Changed elsewhere", never the dialog's name.
   - `DM-08.3 a blank name keeps Save disabled with a message`: Edit; clear the name and type spaces: Save is disabled and "A diagram needs a name." shows; type a name: Save is enabled and the message is gone.
   - `DM-08.4 a long name is cut with an ellipsis, with the full name in a tooltip, on the card and in the top bar`: a 120 character name; the card's `[data-diagram-name]` has `scrollWidth > clientWidth` and `text-overflow: ellipsis`; hover shows a tooltip (`getByRole("tooltip")`) with the full name; open the diagram: the same for `editor-title`.
   - `DM-08.5 the description shows at most two lines with a tooltip, and nothing when empty`: a long description: `[data-diagram-description]` height is at most two line heights (`getComputedStyle` line height) and its tooltip has the full text; a diagram with an empty description has no `[data-diagram-description]` and no empty element is rendered in its place.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Playwright tests for DM-08.1 to DM-08.5 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
