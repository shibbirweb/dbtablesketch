// The real editor's export source against the temporary TypeScript core in a real Web Worker.
import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test, vi } from "vitest";

import everyFieldFileText from "../../../../../../packages/file-format/fixtures/valid/every-field.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import type {
  ExportOptions,
  ExportScopeChoice,
} from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import * as imageColors from "#lib/features/canvas-ui/image-export/image-colors.ts";
import { writeDataDictionaryFile } from "#lib/features/docs/pdf/data-dictionary-file.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";

import * as downloads from "./download-file.ts";
import { createEditorExportSource } from "./editor-export-source.ts";
import { exportFileName, exportFormats, findExportFormat } from "./export-formats.ts";

vi.mock("#lib/features/docs/pdf/data-dictionary-file.ts", () => ({
  writeDataDictionaryFile: vi.fn(),
}));

/** The every-field fixture's Sales group, holding `customers` and `orders`. */
const salesGroupId = "01a2291d-7571-7140-82f0-63944edbbcb4";
const customersTableId = "01a2291d-7571-7147-af92-eaec33cca9fa";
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
  adonisVersion: "v7",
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

/** The editor's session with the every-field diagram open as a diagram of another dialect. */
async function openSessionIn(dialect: Dialect): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(
    bytesOf(everyFieldFileText.replace('"dialect": "postgresql"', `"dialect": "${dialect}"`)),
  );
  return session;
}

/** The editor's export source on a session, with its index loaded and the default canvas look. */
async function editorExportSource(session: CoreSession) {
  const index = new DiagramIndex();
  await index.load(session);
  return createEditorExportSource({
    session,
    index,
    canvasLook: () => ({ gridStyle: "lines", lineLabels: "none" }),
    readDocument: async () =>
      JSON.parse(
        new TextDecoder().decode(await session.serialize({ markSaved: false })),
      ) as Diagram,
  });
}

/** Catches image downloads; returns the files' text (SVG is text). */
function catchImageDownloads(): Promise<{ fileName: string; text: string; mediaType: string }>[] {
  const files: Promise<{ fileName: string; text: string; mediaType: string }>[] = [];
  vi.spyOn(downloads, "downloadBlob").mockImplementation((fileName, blob) => {
    files.push(blob.text().then((text) => ({ fileName, text, mediaType: blob.type })));
  });
  // Unit tests have no DOM to read the theme from.
  vi.spyOn(imageColors, "readImageColors").mockReturnValue(imageColors.printColors);
  return files;
}

/** The ids of the tables an SVG draws. */
function drawnTableIds(svg: string): string[] {
  return [...svg.matchAll(/data-table="([^"]+)"/g)].map((match) => match[1]!).sort();
}

/** Catches the PDFs, which a stand-in for their worker's side writes. */
function catchPdfDownloads(): { fileName: string; mediaType: string }[] {
  const files: { fileName: string; mediaType: string }[] = [];
  vi.mocked(writeDataDictionaryFile).mockResolvedValue({
    file: new Blob(["%PDF-"], { type: "application/pdf" }),
    missingCharacters: [],
  });
  vi.spyOn(downloads, "downloadBlob").mockImplementation((fileName, blob) => {
    files.push({ fileName, mediaType: blob.type });
  });
  return files;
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
    const source = await editorExportSource(await openEveryFieldSession());

    expect(source.canWrite(formatNamed("postgresql"))).toBe(true);
    expect(source.canWrite(formatNamed("json"))).toBe(true);
    expect(source.canWrite(formatNamed("dbml"))).toBe(true);
    expect(source.canWrite(formatNamed("png"))).toBe(true);
    expect(source.canWrite(formatNamed("svg"))).toBe(true);
    expect(source.downloadNote(formatNamed("postgresql"), "PostgreSQL")).toBe(
      editorMessages.exportDialog.editorNote,
    );
    expect(source.downloadNote(formatNamed("png"), "PNG")).toBe(
      editorMessages.exportDialog.editorNote,
    );
  });

  test("EX-10.1 a diagram writes Markdown for AI", async () => {
    const source = await editorExportSource(await openEveryFieldSession());
    const files = catchDownloads();
    const format = formatNamed("markdownForAi");

    expect(source.canWrite(format)).toBe(true);
    await source.write({
      format,
      fileName: exportFileName("Every field", format),
      diagramName: "Every field",
      scope: wholeDiagram,
      options: defaultOptions,
    });

    expect(files).toHaveLength(1);
    expect(files[0]!.fileName).toBe("every-field-for-ai.md");
    expect(files[0]!.mediaType).toBe("text/markdown");
    expect(files[0]!.text).toMatch(/^# Shop: every field\n/);
  });

  test("EX-09.1 EX-09.2 the data dictionary is written from the tables in the scope", async () => {
    const source = await editorExportSource(await openEveryFieldSession());
    const files = catchPdfDownloads();
    const format = formatNamed("dataDictionaryPdf");

    expect(source.canWrite(format)).toBe(true);
    expect(source.downloadNote(format, "Data dictionary (PDF)")).toBe(
      editorMessages.exportDialog.editorNote,
    );
    const writtenTables = async (scope: ExportScopeChoice) => {
      await source.write({
        format,
        fileName: exportFileName("Every field", format),
        diagramName: "Every field",
        scope,
        options: defaultOptions,
      });
      const [description] = vi.mocked(writeDataDictionaryFile).mock.lastCall!;
      return description.tables.map(({ id }) => id);
    };
    const all = await writtenTables(wholeDiagram);
    const { schema } = JSON.parse(everyFieldFileText) as Diagram;
    expect(all.toSorted()).toEqual(schema.tables.map(({ id }) => id).toSorted());
    expect(
      await writtenTables({ scope: "selection", selectedTableIds: [ordersTableId], groupId: null }),
    ).toEqual([ordersTableId]);
    expect(
      (
        await writtenTables({ scope: "group", selectedTableIds: [], groupId: salesGroupId })
      ).toSorted(),
    ).toEqual([customersTableId, ordersTableId].toSorted());
    expect(files).toEqual(
      Array.from({ length: 3 }, () => ({
        fileName: "every-field-data-dictionary.pdf",
        mediaType: "application/pdf",
      })),
    );
  });

  test("EX-03.1 a diagram writes Laravel migrations", async () => {
    const source = await editorExportSource(await openEveryFieldSession());
    const files: { fileName: string; bytes: Uint8Array; mediaType: string }[] = [];
    vi.spyOn(downloads, "downloadFile").mockImplementation((fileName, bytes, mediaType) => {
      files.push({ fileName, bytes: new Uint8Array(bytes), mediaType });
    });
    const format = formatNamed("laravelMigrations");

    expect(source.canWrite(format)).toBe(true);
    expect(source.downloadNote(format, "Laravel migrations")).toBe(
      editorMessages.exportDialog.editorNote,
    );
    await source.write({
      format,
      fileName: exportFileName("Every field", format),
      diagramName: "Every field",
      scope: wholeDiagram,
      options: defaultOptions,
    });

    expect(files).toHaveLength(1);
    expect(files[0]!.fileName).toBe("every-field-laravel-migrations.zip");
    expect(files[0]!.mediaType).toBe("application/zip");
    // "PK", 3, 4: the signature a zip's first file starts with.
    expect([...files[0]!.bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  test("EX-05.2 AdonisJS migrations are written for the chosen version", async () => {
    const session = await openEveryFieldSession();
    const source = await editorExportSource(session);
    // The TypeScript core has no AdonisJS exporter (D6): what it is asked for is the point here.
    const exportFile = vi.spyOn(session, "exportFile").mockResolvedValue({
      bytes: bytesOf("PK"),
      filename: "every-field-adonis-migrations.zip",
      mime: "application/zip",
    });
    const files = catchDownloads();
    const format = formatNamed("adonisMigrations");

    expect(source.canWrite(format)).toBe(true);
    for (const adonisVersion of ["v7", "v6"]) {
      await source.write({
        format,
        fileName: exportFileName("Every field", format),
        diagramName: "Every field",
        scope: wholeDiagram,
        options: { ...defaultOptions, adonisVersion },
      });
      expect(exportFile).toHaveBeenLastCalledWith("adonis", "all", {
        adonis_version: adonisVersion,
      });
    }
    expect(files.map((file) => file.fileName)).toEqual([
      "every-field-adonis-migrations.zip",
      "every-field-adonis-migrations.zip",
    ]);
  });

  test("EX-11.3 only SQL of another dialect asks to switch, for every format and dialect", async () => {
    const sqlDialects: Record<string, string> = {
      mysql: "mysql",
      mariadb: "mariadb",
      postgresql: "postgresql",
      sqlServer: "sqlserver",
      sqlite: "sqlite",
    };
    const labels = editorMessages.exportDialog;
    for (const dialect of ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"] as const) {
      const source = await editorExportSource(await openSessionIn(dialect));
      for (const format of exportFormats) {
        const formatLabel = labels.formats[format.id];
        const isOtherDialect = format.category === "sql" && sqlDialects[format.id] !== dialect;
        const place = `${formatLabel} of a ${dialect} diagram`;
        expect(source.canWrite(format), place).toBe(!isOtherDialect);
        expect(source.downloadNote(format, formatLabel), place).toBe(
          isOtherDialect
            ? `This diagram is ${messages.dialectNames[dialect]}. Switch its dialect to export ${formatLabel}.`
            : labels.editorNote,
        );
      }
    }
  });

  test("EX-04.1 a diagram writes a Laravel Blueprint draft", async () => {
    const source = await editorExportSource(await openEveryFieldSession());
    const files = catchDownloads();
    const format = formatNamed("laravelBlueprint");

    expect(source.canWrite(format)).toBe(true);
    expect(source.downloadNote(format, "Laravel Blueprint")).toBe(
      editorMessages.exportDialog.editorNote,
    );
    await source.write({
      format,
      fileName: exportFileName("Every field", format),
      diagramName: "Every field",
      scope: wholeDiagram,
      options: defaultOptions,
    });

    expect(files).toHaveLength(1);
    expect(files[0]!.fileName).toBe("draft.yaml");
    expect(files[0]!.mediaType).toBe("application/yaml");
    expect(files[0]!.text).toMatch(/^models:$/m);
    expect(files[0]!.text).toMatch(/^ {2}Customer:$/m);
  });

  test("EX-01.1 a MariaDB diagram writes MariaDB SQL only", async () => {
    const session = await openSessionIn("mariadb");
    const source = await editorExportSource(session);
    const exportFile = vi.spyOn(session, "exportFile");
    const files = catchDownloads();

    expect(source.canWrite(formatNamed("mysql"))).toBe(false);
    expect(source.canWrite(formatNamed("mariadb"))).toBe(true);
    expect(source.canWrite(formatNamed("postgresql"))).toBe(false);
    expect(source.downloadNote(formatNamed("mariadb"), "MariaDB")).toBe(
      editorMessages.exportDialog.editorNote,
    );
    expect(source.downloadNote(formatNamed("mysql"), "MySQL")).toBe(
      "This diagram is MariaDB. Switch its dialect to export MySQL.",
    );

    await source.write({
      format: formatNamed("mariadb"),
      fileName: "every-field.sql",
      diagramName: "Every field",
      scope: wholeDiagram,
      options: defaultOptions,
    });

    expect(exportFile).toHaveBeenCalledWith("sql", expect.anything(), expect.anything());
    expect(files).toHaveLength(1);
    expect(files[0]!.text).toMatch(/CREATE TABLE [^\n]*orders/);
  });

  test("DB-10.1 a SQLite diagram writes SQLite SQL only, in one transaction when asked", async () => {
    const source = await editorExportSource(await openSessionIn("sqlite"));
    const files = catchDownloads();

    expect(source.canWrite(formatNamed("sqlite"))).toBe(true);
    expect(source.canWrite(formatNamed("mysql"))).toBe(false);
    expect(source.canWrite(formatNamed("postgresql"))).toBe(false);
    expect(source.downloadNote(formatNamed("sqlite"), "SQLite")).toBe(
      editorMessages.exportDialog.editorNote,
    );

    await source.write({
      format: formatNamed("sqlite"),
      fileName: "every-field-sqlite.sql",
      diagramName: "Every field",
      scope: wholeDiagram,
      options: { ...defaultOptions, wrapInTransaction: true },
    });

    expect(files).toHaveLength(1);
    expect(files[0]!.text).toMatch(/CREATE TABLE [^\n]*orders/);
    expect(files[0]!.text).toMatch(/^BEGIN/m);
    expect(files[0]!.text).not.toContain("ALTER TABLE");
  });

  test("DB-15.1 a SQL Server diagram writes SQL Server SQL only", async () => {
    const source = await editorExportSource(await openSessionIn("sqlserver"));
    const files = catchDownloads();

    expect(source.canWrite(formatNamed("sqlServer"))).toBe(true);
    expect(source.canWrite(formatNamed("postgresql"))).toBe(false);

    await source.write({
      format: formatNamed("sqlServer"),
      fileName: "every-field-sql-server.sql",
      diagramName: "Every field",
      scope: wholeDiagram,
      options: defaultOptions,
    });

    expect(files).toHaveLength(1);
    expect(files[0]!.text).toMatch(/CREATE TABLE [^\n]*\[orders\]/);
  });

  test("EX-03.4 a SQL Server diagram writes Laravel migrations", async () => {
    const source = await editorExportSource(await openSessionIn("sqlserver"));
    const fileNames: string[] = [];
    vi.spyOn(downloads, "downloadFile").mockImplementation((fileName) => {
      fileNames.push(fileName);
    });
    const format = formatNamed("laravelMigrations");

    expect(source.canWrite(format)).toBe(true);
    await source.write({
      format,
      fileName: exportFileName("Every field", format),
      diagramName: "Every field",
      scope: wholeDiagram,
      options: defaultOptions,
    });

    expect(fileNames).toEqual(["every-field-laravel-migrations.zip"]);
  });

  test("SQL in another dialect says to switch the dialect", async () => {
    const source = await editorExportSource(await openEveryFieldSession());

    expect(source.canWrite(formatNamed("mysql"))).toBe(false);
    expect(source.canWrite(formatNamed("mariadb"))).toBe(false);
    expect(source.canWrite(formatNamed("sqlite"))).toBe(false);
    expect(source.canWrite(formatNamed("sqlServer"))).toBe(false);
    expect(source.downloadNote(formatNamed("mysql"), "MySQL")).toBe(
      "This diagram is PostgreSQL. Switch its dialect to export MySQL.",
    );
  });

  test("write sends the scope and the SQL options to the core", async () => {
    const session = await openEveryFieldSession();
    const source = await editorExportSource(session);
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
    const source = await editorExportSource(session);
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

  test("EX-07.3 the image size follows the scope and refuses over the limits", async () => {
    const session = await openEveryFieldSession();
    const source = await editorExportSource(session);
    const renderScope = vi.spyOn(session, "renderScope");
    const files = catchImageDownloads();

    // The fixture's bounds: x -320.5 to 1080, y 20 to 540, with a margin of 40 around.
    expect(source.imageSize(wholeDiagram, 1.25)).toEqual({
      width: Math.ceil(1480.5 * 1.25),
      height: Math.ceil(600 * 1.25),
      isTooLarge: false,
    });
    const selection: ExportScopeChoice = {
      scope: "selection",
      selectedTableIds: [ordersTableId],
      groupId: null,
    };
    // orders: 280 wide, a 34 header and seven rows of 26.
    expect(source.imageSize(selection, 2)).toEqual({
      width: (280 + 80) * 2,
      height: (34 + 7 * 26 + 80) * 2,
      isTooLarge: false,
    });
    expect(source.imageSize(wholeDiagram, 12)?.isTooLarge).toBe(true);

    await expect(
      source.write({
        format: formatNamed("png"),
        fileName: "every-field.png",
        diagramName: "Every field",
        scope: wholeDiagram,
        options: { ...defaultOptions, imageScale: 12 },
      }),
    ).rejects.toThrow(editorMessages.exportDialog.imageTooLargeToWrite);
    expect(renderScope).not.toHaveBeenCalled();
    expect(files).toHaveLength(0);

    // The drawn SVG has the size the dialog showed (SVG is drawn at scale 1).
    await source.write({
      format: formatNamed("svg"),
      fileName: "every-field.svg",
      diagramName: "Every field",
      scope: wholeDiagram,
      options: defaultOptions,
    });
    const svg = (await files[0]!).text;
    const expected = source.imageSize(wholeDiagram, 1)!;
    expect(svg).toContain(`width="${expected.width}" height="${expected.height}"`);
  });

  test("EX-01.2 an image of the selection draws only its tables", async () => {
    const session = await openEveryFieldSession();
    const source = await editorExportSource(session);
    const renderScope = vi.spyOn(session, "renderScope");
    const files = catchImageDownloads();

    await source.write({
      format: formatNamed("svg"),
      fileName: "every-field.svg",
      diagramName: "Every field",
      scope: { scope: "selection", selectedTableIds: [ordersTableId], groupId: null },
      options: defaultOptions,
    });

    expect(renderScope).toHaveBeenCalledWith({ ids: [ordersTableId] });
    const svg = (await files[0]!).text;
    expect(drawnTableIds(svg)).toEqual([ordersTableId]);
    expect(svg).not.toContain("data-group=");
    expect(svg).not.toContain("data-note=");
    expect(svg).not.toContain("data-relationship=");
  });

  test("EX-01.2 an image of a group draws the group and its tables", async () => {
    const session = await openEveryFieldSession();
    const source = await editorExportSource(session);
    const renderScope = vi.spyOn(session, "renderScope");
    const files = catchImageDownloads();

    await source.write({
      format: formatNamed("svg"),
      fileName: "every-field.svg",
      diagramName: "Every field",
      scope: { scope: "group", selectedTableIds: [], groupId: salesGroupId },
      options: defaultOptions,
    });

    expect(renderScope).toHaveBeenCalledWith({
      ids: [salesGroupId, customersTableId, ordersTableId],
    });
    const svg = (await files[0]!).text;
    expect(drawnTableIds(svg)).toEqual([customersTableId, ordersTableId].sort());
    expect(svg).toContain(`data-group="${salesGroupId}"`);
  });

  test("EX-08.1 SVG downloads the drawn SVG with a transparent or white background", async () => {
    const source = await editorExportSource(await openEveryFieldSession());
    const files = catchImageDownloads();
    const svgRequest = {
      format: formatNamed("svg"),
      fileName: "every-field.svg",
      diagramName: "Every field",
      scope: wholeDiagram,
    };

    await source.write({ ...svgRequest, options: defaultOptions });
    await source.write({ ...svgRequest, options: { ...defaultOptions, svgBackground: "white" } });

    const [transparent, white] = await Promise.all(files);
    expect(transparent!.fileName).toBe("every-field.svg");
    expect(transparent!.mediaType).toBe("image/svg+xml");
    expect(transparent!.text).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(transparent!.text).not.toContain("data-background");
    expect(transparent!.text).toContain(">customers<");
    expect(transparent!.text).not.toContain("@font-face");
    expect(white!.text).toMatch(/<rect [^>]*fill="#ffffff" data-background=""/);
  });
});
