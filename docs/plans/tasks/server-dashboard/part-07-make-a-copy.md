# Part 7: Make a copy

## Goal

Make a copy from the card menu and File > Make a copy in the editor on the server build create a new server diagram with the same content, new ids and the name "Copy of <name>" (from the card the dashboard shows the copy and stays; from the editor the copy opens); Make a copy can instead append into another of the user's server diagrams, with IM-03's keep both or override for clashes, saved as one new revision (DM-11.4, DM-11.6).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what part 6 left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`: DM-11.4, DM-11.6 (and DM-04.1, DM-04.2 they follow).
3. `apps/web/src/lib/features/diagrams/{make-diagram-copy.ts, make-copy-dialog.svelte}`, `makeCopyAs` in `apps/web/src/lib/features/diagrams/create-diagram-commands.ts`, `apps/web/src/lib/features/dashboard/{dashboard-page.svelte, edit-diagram-details.ts}` (part 6's on-demand imports and session pattern), `apps/web/tests/server/dashboard-pages.ts`, `apps/web/tests/e2e/saving-copy-into.spec.ts` (the static DM-04.2 steps to mirror).

## Known facts

1. Checked 2026-12-17: `makeDiagramCopy({ source, startSession, storage, copyName, now })` and `copyIntoDiagram({ source, startSession, storage, targetDiagramId, onConflict, now })` take any `StorageAdapter` and an open `CoreSession` as the source. `ServerStorage` is a `StorageAdapter`: `save` of an id it never loaded is a `POST` (SV-06.1, a new diagram), and `copyIntoDiagram` loads the target first, so its `save` is one `PUT` with that revision (one new revision, DM-11.6).
2. The editor already runs both on the server build (`makeCopyAs` in `create-diagram-commands.ts`, toast "Copy made and saved", the copy opens; "Added to <name>" for the other way). This part adds the card path and the server tests for both; change the editor only if a test shows it fails on the server.
3. `make-copy-dialog.svelte` renders props (`isOpen`, `onOpenChange`, `diagramName`, `diagrams: SavedDiagramChoice[]` = `DiagramSummary & { linkedFileName }`, `currentDiagramId`, `onMakeCopy(choice: MakeCopyChoice)`), so the dashboard reuses it as it is (Rules: never a second copy). Its texts ("Add to a saved diagram", Keep both, Override existing) fit the server too.
4. Part 6 had to import the Edit dialog and `editDiagramDetails` on demand because the static build's first load is near its 210000 byte budget (208845 after part 6): import the Make a copy dialog and the copy functions on demand the same way.
5. The dashboard test helper `diagramDocument` makes tables named `table_1` to `table_N`.

## Code

Files: new `apps/web/src/lib/features/dashboard/{copy-dashboard-diagram.ts, copy-dashboard-diagram.test.ts}`, `apps/web/src/lib/features/dashboard/dashboard-page.svelte` (and the `storage` prop's type, widened to what the copy needs), `apps/web/src/routes/+page.svelte` only if the prop type needs it, `apps/web/src/lib/i18n/en.ts` (only new texts), `apps/web/tests/server/dashboard-pages.ts` (a helper option for table names if needed), new `apps/web/tests/server/dashboard-copy.spec.ts`, this README.

1. `copy-dashboard-diagram.ts`, both opening the card's diagram in a source session (`startSession()`, `open(await storage.load(diagram.id))`, `close()` in `finally`):
   - `makeDashboardCopy({ storage, startSession, diagram, now? }): Promise<DashboardDiagram>` calls `makeDiagramCopy` with `copyName: messages.makeCopy.copyName` and returns the copy's card: `{ id: copyId, name: copyName(diagram.name), description: diagram.description, dialect: diagram.dialect, tableCount: diagram.tableCount, editedAt: now, createdAt: now, thumbnailRevision: null, isFavorite: false, revision: storage.revisionOf(copyId) ?? 1 }`.
   - `copyIntoDashboardDiagram({ storage, startSession, diagram, target: DashboardDiagram, onConflict, now? }): Promise<DashboardDiagram>` calls `copyIntoDiagram` and returns `{ ...target, tableCount: <the summary's table count>, editedAt: now, revision: storage.revisionOf(target.id) ?? target.revision }`.
   - Vitest with a fake storage and fake sessions: the source session is opened from the card's bytes and closed even when the copy fails; the returned cards carry the new id, name and revision.
2. `dashboard-page.svelte`: `diagramToCopy` state; cards get `onMakeCopy={(diagram) => (diagramToCopy = diagram)}` (the menu's Make a copy stops being disabled); render `MakeCopyDialog` (imported on demand) with `diagramName={diagramToCopy.name}`, `diagrams` from `dashboard.diagrams` mapped to `SavedDiagramChoice` (`savedAt: editedAt`, `linkedFileName: null`), `currentDiagramId={diagramToCopy.id}`. On `{ target: "new" }`: `dashboard.add(await makeDashboardCopy(...))`, `toast.success(messages.makeCopy.madeOnServer)`, the page stays at `/`. On `{ target: "existing" }`: `dashboard.replace(await copyIntoDashboardDiagram(...))`, `toast.success(messages.makeCopyDialog.addedTo(target.name))`. A failure: `toast.error(messages.makeCopy.notMade, { description })` with `describeStorageProblem` for a `StorageError`, else the error's message; the cards stay as they were.
3. `tests/server/dashboard-copy.spec.ts` (each test its own server; read the dialog's own button names from `make-copy-dialog.svelte`):
   - `DM-11.4 Make a copy on a card makes a new server diagram and the dashboard stays`: "Orders" with 3 tables and a description through the API; menu > Make a copy > the dialog's confirm (New diagram is the default): the URL stays `/`, a "Copy of Orders" card shows with "3 tables"; through the API the copy (`GET /api/diagrams/<copy id>`, the id from its card's `data-dashboard-diagram`) has the same table names and description and none of the source's table ids; the source is unchanged.
   - `DM-11.4 File > Make a copy in the editor on the server build opens the copy`: open "Orders" from its card; File > Make a copy > confirm: the URL becomes `/d/<another id>`, the top bar says "Copy of Orders", and back through the logo both cards show.
   - `DM-11.6 Make a copy into another server diagram, keep both and override, as one new revision`: "Orders" (tables `table_1`, `table_2`) and "Billing" (`table_1`); note Billing's revision from `GET /api/diagrams`; Orders' menu > Make a copy > Add to a saved diagram > Billing > Keep both > confirm: the dashboard stays, Billing's card shows "3 tables"; through the API Billing's revision is exactly one higher and its tables are the original plus both copied ones (the kept clash under IM-03's new name). A second run with Override existing: Billing's table count is 2 more than before the run minus the replaced clash (read the expected count from IM-03's rule in `saving-copy-into.spec.ts`), again one new revision.
   - `DM-11.6 File > Make a copy into another diagram from the editor on the server build`: open Orders; File > Make a copy > Add to a saved diagram > Billing > confirm: the editor stays on Orders, "Added to Billing" shows, Billing's revision is one higher through the API.

## Steps

1. `git pull` on `feat/server-dashboard`; `bun install` if `bun.lock` changed.
2. Follow the Code section; Rust (if changed): fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`; app: the changed package's Vitest and `bun run check`. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the Playwright tests for DM-11.4 and DM-11.6 pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
