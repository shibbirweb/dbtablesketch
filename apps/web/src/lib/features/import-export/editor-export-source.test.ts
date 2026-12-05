// The real editor's export source against the temporary TypeScript core in a real Web Worker.
import { afterEach, describe, expect, test, vi } from "vitest";

import everyFieldFileText from "../../../../../../packages/file-format/fixtures/valid/every-field.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import type {
  ExportOptions,
  ExportScopeChoice,
} from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import { messages } from "#lib/i18n/en.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import * as downloads from "./download-file.ts";
import { createEditorExportSource } from "./editor-export-source.ts";
import { findExportFormat } from "./export-formats.ts";

/** The every-field fixture's Sales group, holding `customers` and `orders`. */
const salesGroupId = "01a2291d-7571-7140-82f0-63944edbbcb4";
const ordersTableId = "01a2291d-7571-7152-8817-29b35f7b7c30";

const wholeDiagram: ExportScopeChoice = { scope: "diagram", selectedTableIds: [], groupId: null };

const defaultOptions: ExportOptions = {
  includeDropStatements: false,
  includeComments: true,
  wrapInTransaction: false,
  imageQuality: "high",
  imageScale: 1.25,
  imageStyle: "online",
  pngBackground: "transparent",
  svgBackground: "transparent",
  adonisVersion: "v5",
};

function formatNamed(formatId: string) {
  const format = findExportFormat(formatId);
  if (format === undefined) {
    throw new Error(`No export format ${formatId}`);
  }
  return format;
}

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

const sessions: CoreSession[] = [];

/** The editor's session with the every-field diagram open (PostgreSQL, one group). */
async function openEveryFieldSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(bytesOf(everyFieldFileText));
  return session;
}

/** Catches downloads instead of handing them to a browser; returns the files' text. */
function catchDownloads(): { fileName: string; text: string; mediaType: string }[] {
  const files: { fileName: string; text: string; mediaType: string }[] = [];
  vi.spyOn(downloads, "downloadFile").mockImplementation((fileName, bytes, mediaType) => {
    files.push({ fileName, text: new TextDecoder().decode(bytes), mediaType });
  });
  return files;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("editor export source", () => {
  test("EX-01.1 SQL in the diagram's dialect, JSON and DBML can be written", async () => {
    const source = createEditorExportSource(await openEveryFieldSession());

    expect(source.canWrite(formatNamed("postgresql"))).toBe(true);
    expect(source.canWrite(formatNamed("json"))).toBe(true);
    expect(source.canWrite(formatNamed("dbml"))).toBe(true);
    expect(source.canWrite(formatNamed("png"))).toBe(false);
    expect(source.canWrite(formatNamed("laravelMigrations"))).toBe(false);
    expect(source.downloadNote(formatNamed("postgresql"), "PostgreSQL")).toBe(
      messages.exportDialog.editorNote,
    );
    expect(source.downloadNote(formatNamed("png"), "PNG")).toBe(
      messages.exportDialog.notInEditorYet("PNG"),
    );
    expect(source.imageSize(wholeDiagram, 1.25)).toBeNull();
  });

  test("SQL in another dialect says to switch the dialect", async () => {
    const source = createEditorExportSource(await openEveryFieldSession());

    expect(source.canWrite(formatNamed("mysql"))).toBe(false);
    expect(source.canWrite(formatNamed("mariadb"))).toBe(false);
    expect(source.canWrite(formatNamed("sqlite"))).toBe(false);
    expect(source.downloadNote(formatNamed("mysql"), "MySQL")).toBe(
      "This diagram is PostgreSQL. Switch its dialect to export MySQL.",
    );
  });

  test("write sends the scope and the SQL options to the core", async () => {
    const session = await openEveryFieldSession();
    const source = createEditorExportSource(session);
    const exportFile = vi.spyOn(session, "exportFile");
    const files = catchDownloads();

    await source.write({
      format: formatNamed("postgresql"),
      fileName: "every-field.sql",
      diagramName: "Every field",
      scope: { scope: "selection", selectedTableIds: [ordersTableId], groupId: null },
      options: {
        ...defaultOptions,
        includeDropStatements: true,
        includeComments: false,
        wrapInTransaction: true,
      },
    });

    expect(exportFile).toHaveBeenCalledWith(
      "sql",
      { ids: [ordersTableId] },
      { include_comments: false, include_drop_statements: true, wrap_in_transaction: true },
    );
    expect(files).toHaveLength(1);
    expect(files[0]!.fileName).toBe("every-field.sql");
    expect(files[0]!.text).toContain("BEGIN;");
    expect(files[0]!.text).toContain("DROP TABLE IF EXISTS");
    expect(files[0]!.text).toMatch(/CREATE TABLE [^\n]*orders/);
    expect(files[0]!.text).not.toMatch(/CREATE TABLE [^\n]*customers/);
    expect(files[0]!.text).not.toContain("COMMENT ON");
  });

  test("a group scope sends the group's id", async () => {
    const session = await openEveryFieldSession();
    const source = createEditorExportSource(session);
    const exportFile = vi.spyOn(session, "exportFile");
    const files = catchDownloads();

    await source.write({
      format: formatNamed("json"),
      fileName: "every-field.dbts.json",
      diagramName: "Every field",
      scope: { scope: "group", selectedTableIds: [], groupId: salesGroupId },
      options: defaultOptions,
    });

    expect(exportFile).toHaveBeenCalledWith("json", { ids: [salesGroupId] }, {});
    const written = JSON.parse(files[0]!.text) as { schema: { tables: { name: string }[] } };
    expect(written.schema.tables.map((table) => table.name).sort()).toEqual([
      "customers",
      "orders",
    ]);
  });
});
