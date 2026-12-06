# Part 7: Export dialog shared

## Goal

The preview's export dialog moves into `apps/web/src/lib/features/canvas-ui/` as a component that renders props (scope, formats, options, what it can write), and the preview renders it with its look and behavior unchanged. The real editor uses it in part 8.

## Read first

- `README.md` (D4).
- `apps/web/src/lib/features/design-preview/export-dialog.svelte` and `preview-export.ts` (the lines the Code section names).
- `apps/web/src/lib/features/import-export/export-formats.ts`.

## Known facts

- `export-dialog.svelte` (431 lines) reads `useEditorPreviewState()` and `usePreviewDiagram()` directly (`export-dialog.svelte:11` to `:12`) and opens from `editor.isExportDialogOpen` (`:112`, `:197`); `layout-state.svelte.ts:87` and `:136` to `:145` hold the open state, checked 2026-12-06.
- The preview writes JSON of the scope itself and says the other formats come with the core (`preview-export.ts:1` to `:4`, `isDownloadableInPreview`).
- `apps/web/tests/e2e/export-design-preview.spec.ts` covers the preview's dialog and must stay green unchanged.

## Code

- Approach: the same split as the import dialog (D12): a port, `ExportSource`, says what a page can write and writes it; the dialog renders props and keeps its own scope and option state. The preview supplies a source that does exactly what the dialog does today (JSON of the scope, the other formats "come with the editor", the image size from its sample geometry). No markup, text, class or behavior changes.
- Files:
  - `apps/web/src/lib/features/canvas-ui/export-dialog/export-source.ts` (new): the types below, and `imageMegapixelLimit`, `imageEdgeLimit` and `ImageSize` moved here from `design-preview/preview-export.ts:27` to `:29` and `:61`.
  - `apps/web/src/lib/features/canvas-ui/export-dialog/export-dialog.svelte`: `git mv apps/web/src/lib/features/design-preview/export-dialog.svelte` here, then change only the script and the lines listed below.
  - `apps/web/src/lib/features/design-preview/preview-export.ts`: import `ExportScope`, `ExportScopeChoice`, `ImageSize`, `imageMegapixelLimit` and `imageEdgeLimit` from `export-source.ts` instead of declaring them; `ScopeChoice` is replaced by `ExportScopeChoice` (same fields); `contentsInScope`, `estimateImageSize`, `previewJson` and `downloadTextFile` stay.
  - `apps/web/src/lib/features/design-preview/preview-export-source.ts` (new): `createPreviewExportSource(diagram: PreviewDiagram): ExportSource`.
  - `apps/web/src/lib/features/design-preview/preview-export-source.test.ts` (new).
  - `apps/web/src/lib/features/design-preview/preview-editor.svelte`: the import at `:54` and `<ExportDialog {diagramName} />` at `:631` as below.
- Names: as in the code below; unit tests `the preview writes only JSON`, `the download note says which formats come with the editor`, `the image size follows the scope`, `JSON of a group holds only its tables`.
- Pattern to copy: `canvas-ui/import-dialog/import-source.ts` (a port type with doc comments) and `design-preview/preview-import-source.ts` (the preview's factory).

```ts
// export-source.ts
// The port the export dialog writes through (EX-01, D12 and part 7 of the core-handoff plan): the
// design preview and the real editor each supply one, so both share the dialog. The dialog keeps
// the scope and the options; the source says what it can write and writes it.
import type { ExportFormat } from "#lib/features/import-export/export-formats.ts";

export type ExportScope = "diagram" | "selection" | "group";

export type ExportScopeChoice = {
  scope: ExportScope;
  selectedTableIds: string[];
  groupId: string | null;
};

/** A group the scope can be, with the number of tables in it. */
export type ExportGroup = { id: string; name: string; tableCount: number };

/** The dialog's option choices, as it holds them (values from the option radios). */
export type ExportOptions = {
  includeDropStatements: boolean;
  includeComments: boolean;
  wrapInTransaction: boolean;
  imageQuality: string;
  /** The scale factor: 1.25 (Standard) or 2 (Large). */
  imageScale: number;
  imageStyle: string;
  pngBackground: string;
  svgBackground: string;
  adonisVersion: string;
};

export type ExportRequest = {
  format: ExportFormat;
  fileName: string;
  diagramName: string;
  scope: ExportScopeChoice;
  options: ExportOptions;
};

/** EX-07.3: images over 25 megapixels or 16,384 px on an edge are refused. */
export const imageMegapixelLimit = 25;
export const imageEdgeLimit = 16_384;

export type ImageSize = { width: number; height: number; isTooLarge: boolean };

export type ExportSource = {
  /** Whether this page can write the format now. */
  canWrite: (format: ExportFormat) => boolean;
  /** The note under Download for a scope with tables. */
  downloadNote: (format: ExportFormat, formatLabel: string) => string;
  /** The image's size at a scale for the scope, or null when the scope has no tables. */
  imageSize: (scope: ExportScopeChoice, scale: number) => ImageSize | null;
  /** Writes the file and hands it to the browser; throws when it cannot. */
  write: (request: ExportRequest) => Promise<void>;
};

// preview-export-source.ts
// The design preview's export source: the preview writes a JSON snapshot of the scope itself;
// every other format says it comes with the editor (D4, D14).
export function createPreviewExportSource(diagram: PreviewDiagram): ExportSource {
  const labels = messages.exportDialog;
  const contents = () => ({ tables: diagram.tables, relationships: diagram.relationships, groups: diagram.groups, notes: diagram.notes });
  return {
    canWrite: (format) => format.isDownloadableInPreview,
    downloadNote: (format, formatLabel) =>
      format.isDownloadableInPreview ? labels.jsonPreviewNote : labels.comesWithEditor(formatLabel),
    imageSize: (scope, scale) => estimateImageSize(contentsInScope(contents(), scope), scale),
    write: async ({ format, fileName, diagramName, scope }) => {
      if (format.id === "json") {
        downloadTextFile(
          fileName,
          previewJson(diagramName, dialectNames[diagram.dialect], contentsInScope(contents(), scope), diagram.enums),
          "application/json",
        );
      }
    },
  };
}
```

`export-dialog.svelte`, script changes (markup unchanged except the lines named):

```ts
type Props = {
  source: ExportSource;
  diagramName: string;
  tableTotal: number;
  groups: ExportGroup[];
  selectedTableIds: string[];
  formatId: ExportFormatId;
  onChooseFormat: (formatId: ExportFormatId) => void;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};
let { source, diagramName, tableTotal, groups, selectedTableIds, formatId, onChooseFormat, isOpen, onOpenChange }: Props = $props();
// Removed: useEditorPreviewState, usePreviewDiagram, dialectNames and the preview-export imports.
// format: findExportFormat(formatId) ?? exportFormatsIn("sql")[0]!; formatLabel: labels.formats[formatId]
const scopeChoice = $derived<ExportScopeChoice>({ scope, selectedTableIds, groupId });
/** Tables in the chosen scope. */
const scopeTableCount = $derived(
  scope === "diagram" ? tableTotal
  : scope === "selection" ? selectedTableIds.length
  : (groups.find((group) => group.id === groupId)?.tableCount ?? 0),
);
const isScopeEmpty = $derived(scopeTableCount === 0);
const imageSize = $derived(
  format.category === "image" && format.optionsKind !== "svg"
    ? source.imageSize(scopeChoice, scaleFactors[imageScale] ?? 1.25)
    : null,
);
const canDownload = $derived(source.canWrite(format) && !isScopeEmpty && !imageSize?.isTooLarge);
// scopeChoices: diagram.tables.length -> tableTotal; diagram.groups.length -> groups.length
// the $effect: editor.isExportDialogOpen -> isOpen; diagram.groups -> groups
// chooseFormat: editor.chooseExportFormat(formatId) -> onChooseFormat(formatId)
async function download() {
  if (!canDownload) {
    return;
  }
  try {
    await source.write({ format, fileName, diagramName, scope: scopeChoice, options: {
      includeDropStatements, includeComments, wrapInTransaction, imageQuality,
      imageScale: scaleFactors[imageScale] ?? 1.25, imageStyle, pngBackground, svgBackground, adonisVersion,
    } });
    toast(labels.downloaded(fileName));
    onOpenChange(false);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error));
  }
}
```

Markup lines that change (nothing else): `<Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) { onOpenChange(false); } }}>`; the group picker `{#if scope === "group" && groups.length > 0}`, `{#each groups as group (group.id)}`, `{group.name} ({labels.tableCount(group.tableCount)})`; the format radio `checked={formatId === categoryFormat.id}`; the description `labels.formatDescriptions[formatId]`; the note's middle branch becomes `{:else}{source.downloadNote(format, formatLabel)}` (one branch for both cases). Update the file's top comment: it renders props and an `ExportSource`, so both pages share it.

`preview-editor.svelte`:

```svelte
import ExportDialog from "#lib/features/canvas-ui/export-dialog/export-dialog.svelte";
import { createPreviewExportSource } from "./preview-export-source.ts";
/** File > Export (EX-01): the preview writes JSON itself. */
const exportSource = createPreviewExportSource(diagram);
const exportGroups = $derived(
  diagram.groups.map((group) => ({
    id: group.id,
    name: group.name,
    tableCount: diagram.tables.filter((table) => table.groupId === group.id).length,
  })),
);

<ExportDialog
  source={exportSource}
  {diagramName}
  tableTotal={diagram.tables.length}
  groups={exportGroups}
  selectedTableIds={editor.selectedTableIds}
  formatId={editor.exportFormat}
  onChooseFormat={(formatId) => editor.chooseExportFormat(formatId)}
  isOpen={editor.isExportDialogOpen}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      editor.closeExport();
    }
  }}
/>
```

Unit tests (`preview-export-source.test.ts`, on a `PreviewDiagram` of the online shop as `preview-import-source.test.ts` builds one): `canWrite` true only for `json`; `downloadNote` for `sql` equals `messages.exportDialog.comesWithEditor(...)` and for `json` equals `jsonPreviewNote`; `imageSize` for a group is smaller than for the whole diagram and null for an empty selection; `write` for `json` with a group scope calls `downloadTextFile` (mock `./preview-export.ts`'s `downloadTextFile` with `vi.mock`, or spy on `URL.createObjectURL`) with text whose `tables` are only the group's.

## Steps

1. `git pull` on `feat/core-handoff`.
2. Move the files and split the props exactly as the Code section lists.
3. Update the preview to pass the props; change no markup, text or classes.
4. Move or add unit tests as the Code section lists; run `cd apps/web && bunx --bun vitest run src/lib/features` and `bun run check`.
5. Commit (`refactor:[#135] ...`) with Status and Handoff, push, wait for CI.

## Done when

- `export-design-preview.spec.ts` and the parity tests pass unchanged in CI; every other check passes.
- No file outside `canvas-ui/` and the preview changes, except imports.

## Review before ending

- `git diff --stat` shows a move plus prop wiring, no new behavior.
- Tick this part in README Status and rewrite README Handoff.
