# Part 8: Export dialog on the editor

## Goal

On the real editor, File > Export with its format submenu and Mod+E open the shared export dialog from part 7: scope first (whole diagram, selected objects, a group), then the format, then its options (EX-01.1); SQL (MySQL, PostgreSQL), JSON and DBML are written by the core's `export` for the chosen scope and downloaded. Code and docs formats show what the preview shows (D4); image formats download from part 8c (D14).

## Read first

- `README.md` (D4, D14, D16), and Handoff from part 7b, and from part 7 (the props, in `export-source.ts`).
- `docs/plans/acceptance/03-import-export.md` lines 61 to 80.
- `apps/web/src/lib/features/shell/menu-bar.svelte` lines 100 to 200 (the export submenu).
- `apps/web/tests/e2e/export-design-preview.spec.ts` (steps to reuse).

## Known facts

- `menu-bar.svelte` already draws the export submenu for a `file.export` command (`:113`, `:141` to `:190`), but the real editor registers no `file.export` (`editor-commands.ts`), checked 2026-12-06.
- The core's `export` request takes `{ format: "sql" | "json" | "dbml", scope: "all" | { ids }, options }` and cuts the scope like a copy (relationships to tables outside it left out) (`requests.ts:176`, `ts-core/export/export-scope.ts`).

## Code

- Approach: the same pattern as import (part 5): an `ExportSource` over the editor's own `CoreSession`, the `file.export` command with Mod+E, and the shared dialog in `diagram-editor.svelte`. The menu bar already draws the export submenu once `file.export` exists (`menu-bar.svelte:113`, `:141` to `:143`, `:166` to `:195`, calling `layout.openExport(formatId)`). The source maps the registry's formats to the core's: SQL formats in the diagram's own dialect, `json` and `dbml` (D16); every other format, images included until part 8c, is not writable yet and says so.
- Files:
  - `apps/web/src/lib/state/core-session.svelte.ts`: method `exportFile` after `serialize` (`:335`).
  - `apps/web/src/lib/features/import-export/editor-export-source.ts` (new): `createEditorExportSource(session: CoreSession): ExportSource`.
  - `apps/web/src/lib/features/import-export/editor-export-source.test.ts` (new).
  - `apps/web/src/lib/features/import-export/download-file.ts` (new): `downloadFile(fileName: string, bytes: ArrayBuffer, mediaType: string): void`, a copy of `design-preview/preview-export.ts` `downloadTextFile` (`:122` to `:132`) taking bytes.
  - `apps/web/src/lib/commands/editor-commands.ts`: `file.export` right after `file.import`.
  - `apps/web/src/lib/features/shell/diagram-editor.svelte`: the source, the props and `<ExportDialog>` before `<ImportDialog>`.
  - `apps/web/src/lib/i18n/en.ts` `exportDialog`: `editorNote`, `otherDialect`, `notInEditorYet` (below).
  - `apps/web/tests/e2e/export-dialog.spec.ts` (new).
  - `CHANGELOG.md`: one line under Unreleased, Added.
- Names: as in the code; unit tests `EX-01.1 SQL in the diagram's dialect, JSON and DBML can be written`, `SQL in another dialect says to switch the dialect`, `write sends the scope and the SQL options to the core`, `a group scope sends the group's id`; e2e titles below.
- Pattern to copy: `features/import-export/editor-import-source.ts` and its test (a real ts-core session on a fixture); `design-preview/preview-editor.svelte` for the `<ExportDialog>` props (part 7), with `layout` in place of `editor`.

```ts
// core-session.svelte.ts
/** Writes the scope in a format (09-core-interface.md, Export): the file's name, type and bytes. */
async exportFile(
  format: RequestPayload<"export">["format"],
  scope: Scope,
  options: Record<string, unknown>,
): Promise<RequestResult<"export">> {
  return this.#client.request("export", { format, scope, options });
}

// editor-export-source.ts
// The real editor's export source (EX-01, D16 of the core-handoff plan): the editor's own core
// session writes SQL in the diagram's dialect, JSON and DBML for the chosen scope.
const sqlFormatDialects: Record<string, Dialect[]> = {
  mysql: ["mysql"],
  mariadb: ["mysql"],
  postgresql: ["postgresql"],
};

/** The core's format for a registry format on this diagram, or null when it cannot write it. */
function coreFormatFor(format: ExportFormat, dialect: Dialect | ""): CoreExportFormat | null {
  if (format.category === "sql") {
    return dialect !== "" && sqlFormatDialects[format.id]?.includes(dialect) ? "sql" : null;
  }
  if (format.id === "json" || format.id === "dbml") {
    return format.id;
  }
  return null;
}

function coreScopeFor(choice: ExportScopeChoice): Scope {
  if (choice.scope === "selection") {
    return { ids: choice.selectedTableIds };
  }
  if (choice.scope === "group" && choice.groupId) {
    return { ids: [choice.groupId] };  // the core takes a group's tables and notes with it (clipboard.ts)
  }
  return "all";
}

export function createEditorExportSource(session: CoreSession): ExportSource {
  const labels = messages.exportDialog;
  return {
    canWrite: (format) => coreFormatFor(format, session.dialect) !== null,
    downloadNote: (format, formatLabel) => {
      if (coreFormatFor(format, session.dialect) !== null) {
        return labels.editorNote;
      }
      if (format.category === "sql" && session.dialect !== "") {
        return labels.otherDialect(formatLabel, messages.dialectNames[session.dialect]);
      }
      return labels.notInEditorYet(formatLabel);
    },
    imageSize: () => null,  // part 8c
    write: async ({ format, fileName, scope, options }) => {
      const coreFormat = coreFormatFor(format, session.dialect);
      if (!coreFormat) {
        throw new Error(labels.notInEditorYet(format.id));
      }
      const coreOptions =
        coreFormat === "sql"
          ? {
              include_comments: options.includeComments,
              include_drop_statements: options.includeDropStatements,
              ...(format.hasTransactionalDdl ? { wrap_in_transaction: options.wrapInTransaction } : {}),
            }
          : {};
      const file = await session.exportFile(coreFormat, coreScopeFor(scope), coreOptions);
      downloadFile(fileName, file.bytes, file.mime);
    },
  };
}

// editor-commands.ts, after file.import
{
  id: "file.export",
  label: labels.export,
  shortcut: "Mod+E",
  // As on the preview: Mod+E opens it while a field has focus too (not in a menu or dialog).
  worksWhileTyping: true,
  run: () => layout.openExport(),
},

// diagram-editor.svelte, script
/** File > Export (EX-01): written by the editor's own core session. */
const exportSource = createEditorExportSource(session);
const exportGroups = $derived(
  index.groups.map((group) => ({ id: group.id, name: group.name, tableCount: index.tableCountOf(group.id) })),
);
const exportSelectedTableIds = $derived(
  selection.selectedIds.filter((id) => index.get(id)?.kind === "table"),
);

// markup, before <ImportDialog>
<ExportDialog
  source={exportSource}
  {diagramName}
  tableTotal={session.counts.tables}
  groups={exportGroups}
  selectedTableIds={exportSelectedTableIds}
  formatId={layout.exportFormat}
  onChooseFormat={(formatId) => layout.chooseExportFormat(formatId)}
  isOpen={layout.isExportDialogOpen}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      layout.closeExport();
    }
  }}
/>

// en.ts, exportDialog, after jsonPreviewNote
editorNote: "The file is written from the diagram as it is now.",
otherDialect: (formatLabel: string, dialectName: string) =>
  `This diagram is ${dialectName}. Switch its dialect to export ${formatLabel}.`,
notInEditorYet: (formatLabel: string) => `${formatLabel} export is not available yet.`,
```

If `session.dialect`'s type or `messages.dialectNames`' keys do not fit `Dialect | ""` as written, adapt the types only and say so in Handoff.

E2e, `apps/web/tests/e2e/export-dialog.spec.ts`. Both sides (`for (const side of sides)`, `openSample(page, side)`, the online shop, PostgreSQL), titles prefixed `${side}: `:
- `EX-01.1 File > Export opens the dialog with the scope first, then the format, then its options`: File > Export > Export... opens the dialog; the headings `1. What to export`, `2. Format`, `3. Options` in that order; Whole diagram checked; Selected tables disabled with no selection; Escape closes; Mod+E opens it again; picking `PostgreSQL` in the submenu opens it with PostgreSQL checked and the SQL options shown (`Include table and column comments` checked, `Start each table with DROP TABLE IF EXISTS`, `Wrap everything in one transaction`).
Real editor only (the preview writes only JSON, D4), each test its own page, using `page.waitForEvent("download")` and reading the file with `download.path()` and `readFileSync`:
- `EX-01.1 PostgreSQL SQL of the whole diagram downloads from the core`: every fixture table's `CREATE TABLE`; with `Start each table with DROP TABLE IF EXISTS` checked the file starts its statements with `DROP TABLE IF EXISTS`; with `Include table and column comments` unchecked no `COMMENT ON`.
- `EX-01.1 the selected tables' SQL holds only them`: select `orders` on the canvas (click its header), Mod+E, Selected tables, PostgreSQL; the file has `CREATE TABLE` for `orders` only and no `REFERENCES` or `FOREIGN KEY` to another table.
- `EX-01.1 JSON and DBML of a group hold only its tables`: A group, pick the first group; JSON parses and its `schema.tables` names equal that group's tables (read them from the fixture: `readFixture("online-shop")`); DBML has `Table` for those tables only.
- `EX-01.1 MySQL SQL says to switch the dialect`: pick `MySQL`; Download disabled; `#export-download-note` says `This diagram is PostgreSQL. Switch its dialect to export MySQL.` (use the label the dialog shows).
Copy the menu and dialog steps from `tests/e2e/export-design-preview.spec.ts` (keep that file as it is).

CHANGELOG line: `- File > Export (Ctrl/Cmd+E) on a diagram writes SQL in its dialect, the .dbts.json file or DBML for the whole diagram, the selected tables or a group, with DROP statements, comments and a transaction (PostgreSQL) as options.`

## Steps

1. `git pull` on `feat/core-handoff`.
2. Register `file.export` and Mod+E on the real editor and render the shared dialog as the Code section says.
3. Write the file through `CoreSession.exportFile` and download it under the dialog's file name with the core's `mime`, as the Code section says.
4. Write `apps/web/tests/e2e/export-dialog.spec.ts`: for both sides, EX-01.1 (scope first, then format, then options); on the real side, the downloaded SQL, JSON and DBML hold only the scope's tables.
5. Unit tests; `bun run check`; CHANGELOG line (export SQL, JSON and DBML).
6. Commit (`feat:[#135] ...`) with Status and Handoff, push, wait for CI.

## Done when

- EX-01.1 tests pass on both sides in CI, the real side's downloads match the scope; every other check passes.

## Review before ending

- The dialog on both pages lists the same formats, options and disabled states.
- Tick this part in README Status and rewrite README Handoff.
