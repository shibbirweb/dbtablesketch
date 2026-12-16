# Part 6: starting from SQL or a file, and dropped files

## Goal

Create with Import SQL creates the empty diagram as Empty does and opens the editor with the Import dialog open; applying fills the diagram, Cancel leaves it empty; Open a file takes a `.dbts.json` file, fills the name and dialect from it and creates it on the server as it is, with a new id when the id exists (409 `diagram_exists`) and the server's reason when it refuses the file; a `.dbts.json` or `.sql` file dropped on the start page opens the launchpad with that start chosen (DM-07.3, DM-07.4, DM-07.5).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/02-diagrams-and-storage.md`, DM-07.3 to DM-07.5 and IM-01.
3. `apps/web/src/routes/+page.svelte`: `createOnServer` (part 5), `openFile` and `<FileDropTarget onFile={openFile} />`; `launchpad-dialog.svelte` (part 5: `DiagramStart`, `LaunchpadChoice`, the `problem` box).
4. `apps/web/src/lib/features/shell/diagram-editor.svelte`: `openedFile()` and the `onMount` open chain (about lines 645 to 680), `importDroppedFile` (about line 950: `layout.openImport()` then `importFlow.readFileBytes(name, bytes)`), the `ImportDialog` at about line 1259.
5. `apps/web/src/lib/features/diagrams/opened-files.ts` (`checkOpenedFile`, `OpenedFileHandOff` and its context, provided in `src/routes/+layout.svelte`), `file-drop-target.svelte`, `open-file-command.ts`.
6. `apps/web/src/lib/storage/server-storage.ts` (`#errorOf` maps the error codes, about line 160) and `storage-adapter.ts` (`StorageError`); `apps/web/src/lib/storage/diagram-summary.ts` (`describeDiagramFile`); `packages/file-format/src/{read.ts, write.ts}` (`readDiagramFile`, `writeDiagramFile`).

## Known facts

1. The start page already has a file drop target (`file-drop-target.svelte`) for static mode's open.
2. The server answers `POST /api/diagrams` with an existing `id` as 409 `diagram_exists` (SV-06.1) and a refused document as 422 `invalid_document` or `format_too_new`, or 413 `body_too_large` (SV-06.7), each with a message. Today `ServerStorage` turns every one of them into `StorageError("failed", message)`; only `revision_conflict` is told apart.
3. The editor opens the Import dialog with `layout.openImport()` and preloads a file with `importFlow.readFileBytes(name, bytes)` (IM-01.2's drop on the open editor); applying and Cancel are the dialog's own (IM-01), so DM-07.3 needs only the opening.
4. Open a file creates the document as it is (DM-07.4): the name and dialect fields show the file's and are read-only while Open a file is chosen with a file (D7 below); nothing goes through a core session except the new id on 409.
5. In server mode the start page's drop today calls `openFile` (static mode's open in the editor); DM-07.5 sends it to the launchpad instead. Static mode's drop stays as it is.

## Code

1. `server-storage.ts`: `diagram_exists` becomes `StorageError("exists", message)` (add `"exists"` to `StorageProblem` in `storage-adapter.ts` and a sentence for it wherever `describeStorageProblem` switches on the problem). Test in `server-storage.test.ts`: `DM-07.4 a 409 diagram_exists is the exists problem`.
2. A hand-off for the editor's first Import (copy `OpenedFileHandOff`'s shape and context; same file or a new `pending-imports.ts` next to it):
   ```
   export type PendingImport = { file: OpenedFile | null };   // null: open the dialog empty
   export class PendingImportHandOff { put(diagramId, pending); take(diagramId): PendingImport | null }
   provide in src/routes/+layout.svelte next to provideOpenedFileHandOff()
   ```
   `diagram-editor.svelte`: after the open chain reaches `controller.status === "ready"`, `const pending = pendingImports.take(diagramId)`; when there is one and the diagram is editable, `layout.openImport()` and, with a file, `importFlow.readFileBytes(file.name, file.bytes)`. A reload has nothing pending, so it opens the diagram alone.
3. `create-new-diagram.ts`: `createServerDiagramFromFile({ file, storage, now }): Promise<string>`:
   ```
   const described = describeDiagramFile(file.bytes)        // throws the file's problem
   try storage.save(described.id, file.bytes, summary from described) → return described.id
   catch StorageError "exists":
     read = readDiagramFile(file.bytes); give read.diagram a new id, made the way the core makes a
     new document's id (find it in the TS core's `new` request and the Rust core; reuse, never invent a format);
     bytes = writeDiagramFile(diagram); storage.save(newId, bytes, summary) → return newId
   other errors pass through (DM-07.4's refused file: the server's message)
   ```
   Tests in `create-new-diagram.test.ts`: `DM-07.4 creates the file's document as it is under its id`, `DM-07.4 an id that exists is created again with a new id`, `DM-07.4 a refused file passes on the server's reason and creates nothing`.
4. `launchpad-dialog.svelte`: new props `initialStart?: DiagramStart` and `initialFile?: OpenedFile | null` (used when the dialog opens, for drops). With Open a file chosen: a file input (`accept=".dbts.json,.json"`, the visible label "Choose a file"); a chosen file is checked with `checkOpenedFile`/`describeDiagramFile` and fills the name and dialect (shown read-only); a file that cannot be read shows its reason in the `problem` box; Create stays disabled until a readable file is chosen. With Import SQL chosen and an `initialFile` (a dropped `.sql`), a line names the file that will wait in the Import dialog. `LaunchpadChoice` gains `file: OpenedFile | null`.
5. `+page.svelte`, `createOnServer(choice)`:
   - `import_sql`: create Empty exactly as part 5 does, `pendingImports.put(id, { file: choice.file })`, then `goto`.
   - `open_file`: `createServerDiagramFromFile`, then `goto(/d/<id>)`; an error returns its message (the dialog shows it).
   - In server mode `<FileDropTarget>` calls a new `openLaunchpadWithFile(file)`: `.sql` opens the launchpad with `import_sql` and the file; any other file with `open_file` and the file (its check runs in the dialog). Static mode keeps `openFile`.
6. Playwright, add to `apps/web/tests/server/diagrams-launchpad.spec.ts` (each test on its own fresh server; a `.sql` and a `.dbts.json` fixture from the existing test fixtures, for example `diagram-steps.ts`'s online shop):
   - `DM-07.3 Create with Import SQL opens the editor with the Import dialog; applying fills the diagram`, and `DM-07.3 Cancel in the Import dialog leaves the empty diagram on the server`.
   - `DM-07.4 Open a file fills the name and dialect and creates the document on the server`, `DM-07.4 opening the same file twice gives two diagrams`, `DM-07.4 a file the server refuses shows the reason and creates nothing` (a routed 422 with a message, or a real file with a format version above the server's).
   - `DM-07.5 dropping a .dbts.json file opens the launchpad with Open a file and that file`, `DM-07.5 dropping a .sql file opens it with Import SQL, and the file waits in the Import dialog` (drop with the `DataTransfer` steps the static e2e tests use for PG-09.1's drop).
7. README Decisions: add D7 (part 6): Open a file shows the file's name and dialect read-only and creates the document unchanged; renaming happens after, in the editor. Copy it as written here unless the code shows a reason not to, and say so in Handoff.

## Steps

1. `git pull` on `feat/server-saving`; `bun install` if `bun.lock` changed.
2. Follow the Code section; `bunx --bun vitest run` for the changed files in `apps/web` (and the changed packages), `bun run check`; Rust checks and `cargo clean` only if Rust changed. Never run Playwright locally.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit (the `server e2e` job runs the server build's Playwright tests) and fix what this part broke.

## Done when

- When the DM-07.3, DM-07.4 and DM-07.5 tests pass in CI and every check on the head commit passes.

## Review before ending

- No password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
