// The real editor's export source (EX-01, D16 of the core-handoff plan): the editor's own core
// session writes SQL in the diagram's dialect, JSON and DBML for the chosen scope. Images (EX-07,
// EX-08, part 8c) are drawn by our own renderer from the scope's render data at the full level:
// SVG as drawn, WebP, PNG and JPG rasterized from it.
import type {
  ExportFormat as CoreExportFormat,
  Dialect,
  IndexEntry,
  Scope,
} from "@dbtablesketch/core-protocol";

import type {
  ExportOptions,
  ExportScopeChoice,
  ExportSource,
} from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import { diagramSvg } from "#lib/features/canvas-ui/image-export/diagram-svg.ts";
import { readImageColors } from "#lib/features/canvas-ui/image-export/image-colors.ts";
import { boundsOfEntries, imageSizeOf } from "#lib/features/canvas-ui/image-export/image-size.ts";
import { canvasTextMeasurer } from "#lib/features/canvas-ui/image-export/svg-text.ts";
import {
  rasterizeSvg,
  type RasterMediaType,
} from "#lib/features/canvas-ui/image-export/rasterize-image.ts";
import type { LineLabels } from "#lib/features/canvas-ui/line-label.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { GridStyle } from "#lib/state/layout-state.svelte.ts";

import { downloadBlob, downloadFile } from "./download-file.ts";
import type { ExportFormat } from "./export-formats.ts";

/** The canvas's look an Online docs image copies (EX-07.2). */
export type CanvasLook = { gridStyle: GridStyle; lineLabels: LineLabels };

export type EditorExportDependencies = {
  session: CoreSession;
  index: DiagramIndex;
  canvasLook: () => CanvasLook;
};

/** The diagram dialects each SQL format can be written from. */
const sqlFormatDialects: Record<string, Dialect[]> = {
  mysql: ["mysql"],
  mariadb: ["mysql"],
  postgresql: ["postgresql"],
};

const rasterMediaTypes: Record<string, RasterMediaType> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
};

/** WebP and JPG quality for Standard and High (EX-07.1). */
const imageQualities: Record<string, number> = { standard: 0.82, high: 0.95 };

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

function isImageFormat(format: ExportFormat): boolean {
  return format.category === "image";
}

function coreScopeFor(choice: ExportScopeChoice): Scope {
  if (choice.scope === "selection") {
    return { ids: choice.selectedTableIds };
  }
  if (choice.scope === "group" && choice.groupId) {
    // The core takes a group's tables and notes with it, as copying does (ts-core/clipboard.ts).
    return { ids: [choice.groupId] };
  }
  return "all";
}

/** The ids `render.get` needs: a group's own id does not bring its tables (part 8b Handoff). */
function renderScopeFor(choice: ExportScopeChoice, index: DiagramIndex): Scope {
  if (choice.scope === "selection") {
    return { ids: choice.selectedTableIds };
  }
  if (choice.scope === "group" && choice.groupId) {
    return { ids: [choice.groupId, ...index.tablesOf(choice.groupId).map((table) => table.id)] };
  }
  return "all";
}

function isDefined<Value>(value: Value | undefined): value is Value {
  return value !== undefined;
}

/** The index entries an image of the scope covers, for its size before drawing (EX-07.3). */
function entriesInScope(choice: ExportScopeChoice, index: DiagramIndex): IndexEntry[] {
  if (choice.scope === "selection") {
    return choice.selectedTableIds.map((tableId) => index.get(tableId)).filter(isDefined);
  }
  if (choice.scope === "group" && choice.groupId) {
    return [index.get(choice.groupId), ...index.tablesOf(choice.groupId)].filter(isDefined);
  }
  // Tables, groups and notes.
  return [...index.entries.values()];
}

/** The page under the drawing: the style's for WebP and JPG, the chosen one for PNG and SVG. */
function imageBackgroundOf(
  format: ExportFormat,
  options: ExportOptions,
): "style" | "transparent" | "white" {
  if (format.optionsKind === "svg") {
    return options.svgBackground === "white" ? "white" : "transparent";
  }
  if (format.optionsKind === "png") {
    return options.pngBackground === "transparent" ? "transparent" : "style";
  }
  return "style";
}

export function createEditorExportSource(dependencies: EditorExportDependencies): ExportSource {
  const { session, index, canvasLook } = dependencies;
  const labels = messages.exportDialog;
  const canWrite = (format: ExportFormat) =>
    isImageFormat(format) || coreFormatFor(format, session.dialect) !== null;

  async function writeImage(
    format: ExportFormat,
    fileName: string,
    scope: ExportScopeChoice,
    options: ExportOptions,
  ): Promise<void> {
    const scale = format.optionsKind === "svg" ? 1 : options.imageScale;
    const size = imageSizeOf(boundsOfEntries(entriesInScope(scope, index)), scale);
    if (!size) {
      throw new Error(labels.emptyScope);
    }
    if (size.isTooLarge) {
      throw new Error(labels.imageTooLargeToWrite);
    }
    const render = await session.renderScope(renderScopeFor(scope, index));
    const look = canvasLook();
    const isPrint = options.imageStyle === "print";
    const colors = readImageColors();
    const drawn = diagramSvg(render, {
      style: isPrint ? "print" : "onlineDocs",
      background: imageBackgroundOf(format, options),
      scale,
      notation: session.relationshipStyle,
      gridStyle: look.gridStyle,
      lineLabels: look.lineLabels,
      dialect: session.dialect,
      colors,
      measureText: canvasTextMeasurer(),
    });
    if (!drawn) {
      throw new Error(labels.emptyScope);
    }
    if (format.optionsKind === "svg") {
      downloadBlob(fileName, new Blob([drawn.svg], { type: "image/svg+xml" }));
      return;
    }
    const mediaType = rasterMediaTypes[format.id];
    if (!mediaType) {
      throw new Error(labels.notInEditorYet(format.id));
    }
    const quality =
      format.optionsKind === "lossyImage" ? imageQualities[options.imageQuality] : undefined;
    // JPG has no transparency: the style's page color goes under it.
    const fill = mediaType === "image/jpeg" ? (isPrint ? "#ffffff" : colors.background) : null;
    downloadBlob(fileName, await rasterizeSvg(drawn, mediaType, quality, fill));
  }

  return {
    canWrite,
    downloadNote: (format, formatLabel) => {
      if (canWrite(format)) {
        return labels.editorNote;
      }
      if (format.category === "sql" && session.dialect !== "") {
        return labels.otherDialect(formatLabel, messages.dialectNames[session.dialect]);
      }
      return labels.notInEditorYet(formatLabel);
    },
    imageSize: (scope, scale) => imageSizeOf(boundsOfEntries(entriesInScope(scope, index)), scale),
    write: async ({ format, fileName, scope, options }) => {
      if (isImageFormat(format)) {
        await writeImage(format, fileName, scope, options);
        return;
      }
      const coreFormat = coreFormatFor(format, session.dialect);
      if (!coreFormat) {
        throw new Error(labels.notInEditorYet(format.id));
      }
      const coreOptions =
        coreFormat === "sql"
          ? {
              include_comments: options.includeComments,
              include_drop_statements: options.includeDropStatements,
              ...(format.hasTransactionalDdl
                ? { wrap_in_transaction: options.wrapInTransaction }
                : {}),
            }
          : {};
      const file = await session.exportFile(coreFormat, coreScopeFor(scope), coreOptions);
      downloadFile(fileName, file.bytes, file.mime);
    },
  };
}
