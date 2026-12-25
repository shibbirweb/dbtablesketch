import { afterEach, describe, expect, test, vi } from "vitest";

import type { ExportScopeChoice } from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import { findExportFormat } from "#lib/features/import-export/export-formats.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import * as previewExport from "./preview-export.ts";
import { createPreviewExportSource } from "./preview-export-source.ts";
import { onlineShopSample } from "./sample-schema.ts";

function formatNamed(formatId: string) {
  const format = findExportFormat(formatId);
  if (format === undefined) {
    throw new Error(`No export format ${formatId}`);
  }
  return format;
}

const wholeDiagram: ExportScopeChoice = { scope: "diagram", selectedTableIds: [], groupId: null };

/** For the formats the preview writes itself. */
const noCode = {
  dbmlFile: async (): Promise<ArrayBuffer> => {
    throw new Error("No DBML is written here");
  },
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("design preview export source", () => {
  test("the preview writes only JSON, DBML and the data dictionary", () => {
    const source = createPreviewExportSource(new PreviewDiagram(onlineShopSample()), noCode);
    expect(source.canWrite(formatNamed("json"))).toBe(true);
    expect(source.canWrite(formatNamed("dbml"))).toBe(true);
    expect(source.canWrite(formatNamed("dataDictionaryPdf"))).toBe(true);
    expect(source.canWrite(formatNamed("postgresql"))).toBe(false);
    expect(source.canWrite(formatNamed("png"))).toBe(false);
  });

  test("the download note says which formats come with the editor", () => {
    const source = createPreviewExportSource(new PreviewDiagram(onlineShopSample()), noCode);
    expect(source.downloadNote(formatNamed("postgresql"), "PostgreSQL")).toBe(
      editorMessages.exportDialog.comesWithEditor("PostgreSQL"),
    );
    expect(source.downloadNote(formatNamed("json"), "JSON")).toBe(
      editorMessages.exportDialog.jsonPreviewNote,
    );
  });

  test("the image size follows the scope", () => {
    const diagram = new PreviewDiagram(onlineShopSample());
    const source = createPreviewExportSource(diagram, noCode);
    const groupId = diagram.groups[0]!.id;
    const whole = source.imageSize(wholeDiagram, 1.25)!;
    const group = source.imageSize({ scope: "group", selectedTableIds: [], groupId }, 1.25)!;
    expect(group.width * group.height).toBeLessThan(whole.width * whole.height);
    expect(
      source.imageSize({ scope: "selection", selectedTableIds: [], groupId: null }, 1.25),
    ).toBeNull();
  });

  test("JSON of a group holds only its tables", async () => {
    const diagram = new PreviewDiagram(onlineShopSample());
    const downloadSpy = vi.spyOn(previewExport, "downloadTextFile").mockImplementation(() => {});
    const groupId = diagram.groups[0]!.id;
    const expectedIds = diagram.tables
      .filter((table) => table.groupId === groupId)
      .map((table) => table.id);
    await createPreviewExportSource(diagram, noCode).write({
      format: formatNamed("json"),
      fileName: "shop.json",
      diagramName: "Shop",
      scope: { scope: "group", selectedTableIds: [], groupId },
      options: {
        includeDropStatements: false,
        includeComments: true,
        wrapInTransaction: false,
        imageQuality: "standard",
        imageScale: 1.25,
        imageStyle: "onlineDocs",
        pngBackground: "style",
        svgBackground: "transparent",
        adonisVersion: "v7",
      },
    });
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const written = JSON.parse(downloadSpy.mock.calls[0]![1]) as { tables: { id: string }[] };
    expect(written.tables.map((table) => table.id)).toEqual(expectedIds);
    expect(expectedIds.length).toBeGreaterThan(0);
  });
});
