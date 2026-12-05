# Part 3: Open SQL files

## Goal

The list's Open button, File > Open and a file dropped on the list page open a `.sql` file as a new diagram named after the file, and what the import skipped or warned about is shown to the user (PG-09.1). The import dialog comes in parts 4 to 6.

## Read first

- `README.md`.
- `docs/plans/acceptance/02-diagrams-and-storage.md` line 33 (PG-09.1).
- `apps/web/src/lib/features/diagrams/opened-files.ts`, `diagram-storage-controller.svelte.ts` lines 100 to 135.
- `apps/web/tests/e2e/open-and-save.spec.ts` lines 55 to 120.

## Known facts

- `checkOpenedFile` refuses every `.sql` file with `messages.fileOpening.sqlNotYet` ("SQL files open once SQL import is ready", `opened-files.ts:16` to `:20`, `en.ts:76`), checked 2026-12-06.
- `DiagramStorageController.openFile` already opens SQL bytes in the core with the file's name and never keeps an SQL file's handle (`diagram-storage-controller.svelte.ts:122` to `:129`).
- `CoreSession.open` keeps the core's `open` warnings in `session.warnings` (`core-session.svelte.ts:118` to `:128`, `:309`); no UI reads them yet.
- The diagram id of a `.dbts.json` file comes from its content (`describeDiagramFile`); an SQL file has none until the core opens it.
- `open-and-save.spec.ts:63` tests PG-09.1 for `.dbts.json` only.
- The core's `open` of SQL returns `warnings` as `Line N: <warning>` and `Line N: skipped <statement>` (`ts-core/requests/session-requests.ts:68` to `:74`); `CoreSession.open(bytes, format?, diagramName?)` and `serialize({ markSaved })` exist (`core-session.svelte.ts:118`, `:289`).
- Three places open a chosen or dropped file through `openFileInEditor`: the list (`src/routes/+page.svelte:78`), File > Open (`create-diagram-commands.ts:90`) and a drop on the editor (`diagram-editor.svelte:586`; part 6 sends `.sql` drops on the editor to the import dialog instead). The toast host is `<Toaster>` in `src/routes/+layout.svelte:20`, so a toast survives the move to the editor.

## Code

- Approach (D11): an SQL file is read by a short-lived core session, the way a new diagram is made (`features/diagrams/create-new-diagram.ts`): the core opens the SQL (a new document id, named after the file), the session serializes it, and the editor gets that diagram as a `.dbts.json` file with no handle under the new id. So the editor route always has an id first, Save to file never touches the `.sql`, and no protocol change is needed. The core's `open` warnings (warnings and `Line N: skipped ...`) show in one toast; the full log is the import dialog's (parts 4 to 6).
- Files:
  - `apps/web/src/lib/features/diagrams/sql-file.ts` (new): `readSqlFile(file, startSession)`.
  - `apps/web/src/lib/features/diagrams/sql-file.test.ts` (new).
  - `apps/web/src/lib/features/diagrams/opened-files.ts`: `checkOpenedFile` no longer refuses `.sql`; a `.sql` name returns `{ ok: true, diagramId: null }` (type `FileCheck` becomes `{ ok: true; diagramId: string | null } | { ok: false; message: string }`, null meaning "an SQL file, read it first"); update the comment at `:16` to `:20`.
  - `apps/web/src/lib/features/diagrams/open-file-command.ts`: `OpenFileOptions` gets `startSession: () => Promise<CoreSession>`; when `check.diagramId === null`, call `readSqlFile`, show the warnings toast, then hand off and go to the editor with the read diagram's id (never `openHere`).
  - Callers pass `startSession`: `src/routes/+page.svelte:78` (the list already has one at `:61`), `features/diagrams/create-diagram-commands.ts:90` (`options.startSession`), `features/shell/diagram-editor.svelte:586` (the same function it passes to `createDiagramCommands` at `:217`; lift it into a `startSecondSession` const and use it in both places).
  - `apps/web/src/lib/i18n/en.ts` `fileOpening` (`:75`): remove `sqlNotYet`; `notOpenable` ends "Open a .dbts.json diagram file or an .sql file."; add `openedWithWarnings` and `moreWarnings`.
  - `apps/web/tests/e2e/diagram-files.ts`: `shopSqlText` (the MySQL shop fixture plus one view) and `shopSqlFile`.
  - `apps/web/tests/e2e/open-and-save.spec.ts`: one new test after the PG-09.1 test at `:63`.
  - `CHANGELOG.md` under Unreleased: "Open an .sql file (MySQL or PostgreSQL `CREATE TABLE` statements) from File > Open, the diagram list or by dropping it: it becomes a new diagram, and what was skipped is listed."
- Names: `readSqlFile`, type `ReadSqlFile = { file: OpenedFile; diagramId: string; warnings: string[] }`, constant `shownWarningCount = 3`; messages `openedWithWarnings(diagramName: string, warningCount: number)` giving `Opened ${diagramName} with ${warningCount} warning(s)` (singular for 1) and `moreWarnings(count: number)` giving `and ${count} more`; unit tests `PG-09.1 an SQL file becomes a diagram file named after it, with a new id and no handle` and `PG-09.1 an SQL file's skipped statements come back as warnings`; e2e test `PG-09.1 the list's Open button, File > Open and dropping a file open an .sql file as a new diagram`.
- Pattern to copy: `create-new-diagram.ts:22` to `:39` (start a session, use it, close it in `finally`); `diagram-storage-controller.svelte.test.ts:79` (a real `CoreSession(startCoreWorker())` in a unit test); the PG-09.1 e2e test at `open-and-save.spec.ts:63` to `:80` (list Open with `filechooser`, `chooseFileMenuItem`, `dropFile`) and `saveToFileAndRead`.

```ts
// sql-file.ts
// Opening an SQL file (PG-09.1): a short-lived core session reads the SQL into a new diagram
// named after the file, and the editor opens that diagram as a file with no handle, so Save to
// file never writes over the .sql (D11 of the core handoff plan).
export async function readSqlFile(file: OpenedFile, startSession: () => Promise<CoreSession>): Promise<ReadSqlFile> {
  const diagramName = file.name.slice(0, -".sql".length);
  const session = await startSession();
  try {
    const opened = await session.open(file.bytes, undefined, diagramName);
    const bytes = await session.serialize({ markSaved: false });
    return { file: { name: `${diagramName}.dbts.json`, bytes, handle: null }, diagramId: opened.document_id, warnings: opened.warnings };
  } finally {
    session.close();
  }
}

// open-file-command.ts, after the failed-check branch
if (check.diagramId === null) {
  const read = await readSqlFile(file, options.startSession);
  showOpenWarnings(read.file.name.slice(0, -".dbts.json".length), read.warnings);
  options.handOff.put(read.diagramId, read.file);
  await goto(resolve("/d/[id]", { id: read.diagramId }));
  return;
}

function showOpenWarnings(diagramName: string, warnings: string[]) {
  if (warnings.length === 0) {
    return;
  }
  const shown = warnings.slice(0, shownWarningCount);
  const hiddenCount = warnings.length - shown.length;
  toast.warning(messages.fileOpening.openedWithWarnings(diagramName, warnings.length), {
    description: [...shown, ...(hiddenCount > 0 ? [messages.fileOpening.moreWarnings(hiddenCount)] : [])].join("\n"),
  });
}
```

The e2e test, with `withoutFileSystemAccess(page)` first: the list's Open with `shopSqlFile` (name `shop.sql`) shows `editor-title` "shop", the `customers` table on the canvas, and the toast "Opened shop with 1 warning" with "skipped CREATE VIEW"; `saveToFileAndRead` gives file name `shop.dbts.json`; File > Open with the same file renamed `menu-shop.sql` shows "menu-shop"; back on the list, `dropFile` with `dropped-shop.sql` shows "dropped-shop".

## Steps

1. `git pull` on `feat/core-handoff`.
2. Write `sql-file.ts` with its unit tests and change `opened-files.ts`, `open-file-command.ts` and the three callers as in Code; remove `sqlNotYet`.
3. Update `en.ts` (`openedWithWarnings`, `moreWarnings`, `notOpenable`) and fix any test that asserts the old `notOpenable` text (`grep -rn \"Open a .dbts.json diagram file\" apps/web`).
4. Add `shopSqlText` and `shopSqlFile` to `diagram-files.ts` and the e2e test to `open-and-save.spec.ts`, as in Code.
5. `cd apps/web && bunx --bun vitest run src/lib/features/diagrams`, `bun run check`; the CHANGELOG line from Code.
6. Commit (`feat:[#248] SQL files open as a new diagram, with what was skipped listed`) with Status and Handoff, push, wait for CI.

## Done when

- The PG-09.1 tests pass in CI for `.dbts.json` and `.sql` on all three ways in; every other check passes.

## Review before ending

- Save to file after opening an SQL file writes a `.dbts.json`, never over the `.sql` (a unit test or the e2e test shows it).
- Tick this part in README Status and rewrite README Handoff.
