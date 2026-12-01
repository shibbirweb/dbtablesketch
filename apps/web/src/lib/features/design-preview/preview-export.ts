// What the design preview's export dialog can work out from its sample data: the tables in the
// chosen scope (EX-01), an estimate of the image size against the limits (EX-07.3), and a plain
// JSON snapshot of the scope (EX-06 in spirit; the `.dbts.json` document comes with the core).
// SQL, framework and image generators are the core's job in Phase 1 (D14), not this file's.
import {
  groupPadding,
  groupHeaderHeight,
  tableHeight,
} from "#lib/features/design-preview/canvas/table-geometry.ts";
import type {
  SampleEnum,
  SampleGroup,
  SampleNote,
  SampleRelationship,
  SampleTable,
} from "#lib/features/design-preview/sample-schema.ts";

export type ExportScope = "diagram" | "selection" | "group";

export type DiagramContents = {
  tables: SampleTable[];
  relationships: SampleRelationship[];
  groups: SampleGroup[];
  notes: SampleNote[];
};

/** EX-07.3: images over 25 megapixels or 16,384 px on an edge are refused. */
export const imageMegapixelLimit = 25;
export const imageEdgeLimit = 16_384;
/** Space kept around the exported objects, in diagram units. */
const imageMargin = 40;

export type ScopeChoice = {
  scope: ExportScope;
  selectedTableIds: string[];
  groupId: string | null;
};

/** The diagram's objects inside the scope: relationships only between tables in it. */
export function contentsInScope(diagram: DiagramContents, choice: ScopeChoice): DiagramContents {
  if (choice.scope === "diagram") {
    return diagram;
  }
  const tableIds = new Set(
    choice.scope === "selection"
      ? choice.selectedTableIds
      : diagram.tables.filter((table) => table.groupId === choice.groupId).map((table) => table.id),
  );
  const tables = diagram.tables.filter((table) => tableIds.has(table.id));
  return {
    tables,
    relationships: diagram.relationships.filter(
      (relationship) =>
        tableIds.has(relationship.fromTableId) && tableIds.has(relationship.toTableId),
    ),
    groups: diagram.groups.filter((group) => tables.some((table) => table.groupId === group.id)),
    notes: [],
  };
}

export type ImageSize = { width: number; height: number; isTooLarge: boolean };

/** The exported image's size in pixels at a scale, from the scope's bounds. */
export function estimateImageSize(contents: DiagramContents, scale: number): ImageSize | null {
  const rectangles = [
    ...contents.tables.map((table) => ({
      left: table.x,
      top: table.y,
      right: table.x + table.width,
      bottom: table.y + tableHeight(table),
    })),
    ...contents.notes.map((note) => ({
      left: note.x,
      top: note.y,
      right: note.x + note.width,
      bottom: note.y + note.height,
    })),
  ];
  if (rectangles.length === 0) {
    return null;
  }
  // Group frames reach past their tables by the padding and the header.
  const groupReach = contents.groups.length > 0 ? groupPadding : 0;
  const groupHeaderReach = contents.groups.length > 0 ? groupPadding + groupHeaderHeight : 0;
  const left = Math.min(...rectangles.map((rectangle) => rectangle.left)) - groupReach;
  const top = Math.min(...rectangles.map((rectangle) => rectangle.top)) - groupHeaderReach;
  const right = Math.max(...rectangles.map((rectangle) => rectangle.right)) + groupReach;
  const bottom = Math.max(...rectangles.map((rectangle) => rectangle.bottom)) + groupReach;
  const width = Math.ceil((right - left + imageMargin * 2) * scale);
  const height = Math.ceil((bottom - top + imageMargin * 2) * scale);
  const isTooLarge =
    width > imageEdgeLimit ||
    height > imageEdgeLimit ||
    width * height > imageMegapixelLimit * 1_000_000;
  return { width, height, isTooLarge };
}

/**
 * The scope as pretty-printed JSON, so the file opens in any editor. It is the preview's own
 * shape, marked as such, not the `.dbts.json` format (06-data-model.md).
 */
export function previewJson(
  diagramName: string,
  dialect: string,
  contents: DiagramContents,
  enums: SampleEnum[] = [],
): string {
  const snapshot = {
    preview_export: true,
    name: diagramName,
    dialect,
    ...(enums.length > 0 ? { enums } : {}),
    tables: contents.tables,
    relationships: contents.relationships,
    groups: contents.groups,
    notes: contents.notes,
  };
  return `${JSON.stringify(snapshot, null, 2)}\n`;
}

/** Hands a text file to the browser as a download. */
export function downloadTextFile(fileName: string, text: string, mediaType: string) {
  const fileUrl = URL.createObjectURL(new Blob([text], { type: mediaType }));
  const link = document.createElement("a");
  link.href = fileUrl;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked a moment later, so the browser has started the download first.
  setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
}
