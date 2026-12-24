// The data dictionary's PDF, written and read back (DC-05, EX-09).
import { existsSync, readFileSync } from "node:fs";

import type { Diagram, Table } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { describeDocs, shownDocsName, type DocsTable } from "../docs-description.ts";
import { dataDictionaryContent } from "./data-dictionary-content.ts";
import { documentInScope } from "./document-in-scope.ts";
import { fontAddresses } from "./font-addresses.ts";
import { fontSourcesByStyle } from "./font-sources.ts";
import { readPdf, type ReadPdf } from "./read-pdf.ts";
import { writeDataDictionary, type DataDictionaryProgress } from "./write-data-dictionary.ts";

const packagesFolder = new URL("../../../../../../../packages/", import.meta.url);
const fontsFolder = new URL("../../../../../node_modules/@fontsource/", import.meta.url);
const exportedAt = new Date(2026, 11, 25, 9, 30);

function readFixture(path: string): Diagram {
  return JSON.parse(readFileSync(new URL(path, packagesFolder), "utf8")) as Diagram;
}

const onlineShop = () => readFixture("core-protocol/fixtures/online-shop/postgresql.dbts.json");
const everyField = () => readFixture("file-format/fixtures/valid/every-field.dbts.json");

/** The file of a font, and which were asked for. */
function fontLoader() {
  const loadedFonts: string[] = [];
  return {
    loadedFonts,
    loadFont: async (fileName: string) => {
      loadedFonts.push(fileName);
      const family = ["ibm-plex-sans", "ibm-plex-mono", "noto-sans-math"].find((name) =>
        fileName.startsWith(name),
      );
      return new Uint8Array(readFileSync(new URL(`${family}/files/${fileName}.woff`, fontsFolder)));
    },
  };
}

async function write(document: Diagram, onProgress?: (progress: DataDictionaryProgress) => void) {
  const { loadedFonts, loadFont } = fontLoader();
  const description = describeDocs(document);
  const written = await writeDataDictionary(
    dataDictionaryContent(description, exportedAt),
    loadFont,
    onProgress,
  );
  return { ...written, description, loadedFonts };
}

/** The pages of a table: from the one the contents name up to the next table's. */
function pagesOfTable(pdf: ReadPdf, tables: readonly DocsTable[], table: DocsTable) {
  const pageOf = (position: number) =>
    pdf.pages.findIndex(
      ({ text }, page) => page > 1 && text.startsWith(shownDocsName(tables[position]!)),
    );
  const position = tables.indexOf(table);
  const end = position === tables.length - 1 ? pdf.pages.length : pageOf(position + 1);
  return pdf.pages.slice(pageOf(position), end);
}

/** The text without its spaces, for a text that may run over several lines. */
const packed = (text: string) => text.replaceAll(/\s/g, "");

const longTable = (document: Diagram, columnCount: number): Table => {
  const table = document.schema.tables[0]!;
  const column = table.columns.at(-1)!;
  return {
    ...table,
    columns: Array.from({ length: columnCount }, (_, position) => ({
      ...column,
      id: `column-${position}`,
      name: `measure_${position}`,
      comment: `What measure ${position} is`,
    })),
  };
};

/** The first table alone, changed. */
function withOnlyTable(document: Diagram, table: Table): Diagram {
  const alone = documentInScope(document, [table.id]);
  return { ...alone, schema: { ...alone.schema, tables: [table] } };
}

describe("the data dictionary's PDF", () => {
  test("DC-05.1 is A4 with a cover, the contents with page numbers, and a page for each table", async () => {
    const { file, description } = await write(onlineShop());
    expect(file.type).toBe("application/pdf");
    expect(await file.slice(0, 5).text()).toBe("%PDF-");

    const pdf = await readPdf(file);
    expect(pdf.size.width).toBeCloseTo(595.28, 1);
    expect(pdf.size.height).toBeCloseTo(841.89, 1);
    expect(pdf.title).toBe("Online shop · Data dictionary");
    expect(pdf.pages).toHaveLength(description.tables.length + 2);

    const [cover, contents] = pdf.pages;
    for (const text of [
      "Data dictionary",
      "Online shop",
      "Database: PostgreSQL",
      "Exported: December 25, 2026",
      "Tables: 17",
      "Columns: 79",
      "Relationships: 14",
    ]) {
      expect(cover!.text).toContain(text);
    }
    expect(contents!.text.startsWith("Contents")).toBe(true);
    for (const [position, table] of description.tables.entries()) {
      const pageNumber = position + 3;
      expect(contents!.text).toMatch(new RegExp(`(^| )${table.name} ${pageNumber}( |$)`));
      expect(pdf.pages[pageNumber - 1]!.text.startsWith(`${table.name} `)).toBe(true);
    }
  });

  test("DC-05.1 contents longer than a page are counted before the tables' pages", async () => {
    const document = onlineShop();
    const [table] = document.schema.tables;
    document.schema.relationships = [];
    document.schema.tables = Array.from({ length: 120 }, (_, position) => ({
      ...table!,
      id: `table-${position}`,
      name: `ledger_${position}`,
    }));
    const pdf = await readPdf((await write(document)).file);
    const contentsPages = pdf.pages.findIndex(({ text }) => text.startsWith("ledger_0 Group")) - 1;
    expect(contentsPages).toBeGreaterThan(1);
    expect(pdf.pages).toHaveLength(1 + contentsPages + 120);
    const lastPage = pdf.pages.length;
    expect(pdf.pages[contentsPages]!.text).toContain(`ledger_119 ${lastPage}`);
    expect(pdf.pages[lastPage - 1]!.text.startsWith("ledger_119 ")).toBe(true);
  });

  test.each([
    ["the online shop", onlineShop],
    ["every field of the format", everyField],
  ])("DC-05.2 a table's pages of %s say what its docs page shows", async (_, readDocument) => {
    const { file, description } = await write(readDocument());
    const pdf = await readPdf(file);
    for (const table of description.tables) {
      const text = pagesOfTable(pdf, description.tables, table)
        .map((page) => page.text)
        .join(" ");
      const expected = [
        table.comment,
        ...table.columns.flatMap((column) => [
          column.name,
          column.typeText,
          column.comment,
          column.defaultText ?? "",
          ...column.attributes,
          ...(column.enumValues ?? []),
        ]),
        ...table.indexes.flatMap(({ name, parts, method, comment }) => [
          name ?? "generated",
          ...parts,
          method ?? "",
          comment,
        ]),
        ...table.checks.flatMap(({ name, expression }) => [name ?? "generated", expression]),
        ...[...table.references, ...table.referencedBy].flatMap((relationship) => [
          relationship.name ?? "",
          ...relationship.columnNames,
          ...relationship.otherColumnNames.map(
            (columnName) => `${shownDocsName(relationship.otherTable)}.${columnName}`,
          ),
        ]),
      ];
      expect(expected.filter((part) => !packed(text).includes(packed(part)))).toEqual([]);
      for (const [heading, rows] of [
        ["Indexes", table.indexes],
        ["Checks", table.checks],
        ["References", table.references],
        ["Referenced by", table.referencedBy],
      ] as const) {
        expect(text.includes(` ${heading} `)).toBe(rows.length > 0);
      }
    }
  });

  test("DC-05.2 a columns table that runs onto the next pages repeats its header row", async () => {
    const document = onlineShop();
    const { file } = await write(withOnlyTable(document, longTable(document, 100)));
    const pages = (await readPdf(file)).pages.slice(2);
    expect(pages.length).toBeGreaterThan(2);
    for (const { text } of pages) {
      expect(text).toContain("Name Type Nullable Default Key Attributes Comment measure_");
    }
    const text = pages.map((page) => page.text).join(" ");
    for (let position = 0; position < 100; position += 1) {
      expect(text.split(`measure_${position} `)).toHaveLength(2);
    }
  });

  test("DC-05.2 a comment longer than a page and a name wider than its column lose nothing", async () => {
    const document = onlineShop();
    const table = longTable(document, 2);
    const sentences = Array.from({ length: 900 }, (_, position) => `Sentence ${position} ends.`);
    const longName = Array.from({ length: 60 }, (_, position) => `part${position}`).join("_");
    table.columns[0] = { ...table.columns[0]!, comment: sentences.join(" ") };
    table.columns[1] = { ...table.columns[1]!, name: longName };
    const pages = (await readPdf((await write(withOnlyTable(document, table))).file)).pages.slice(
      2,
    );
    expect(pages.length).toBeGreaterThan(2);
    const rows = pages
      .map(({ text }) => text.replace(/ Online shop · Data dictionary \d+$/, ""))
      .join(" ")
      .replaceAll(/Name Type Nullable Default Key Attributes Comment /g, "");
    const lost = [...sentences, longName].filter((text) => !packed(rows).includes(packed(text)));
    expect(lost).toEqual([]);
  });

  test("DC-05.3 accented letters and other scripts are read back unchanged", async () => {
    const document = onlineShop();
    const [table] = document.schema.tables;
    // The third has its accent as a character of its own.
    const texts = ["café", "ñandú", "cafe\u0301s", "Ελλάδα", "Привет", "Đặng", "paid → sent ≥ 3"];
    table!.name = "ñandú";
    table!.comment = texts.join(" ");
    table!.columns[0]!.name = "café";
    table!.columns[0]!.comment = texts.join(" ");
    const { file, missingCharacters } = await write(document);
    const { pages } = await readPdf(file);
    expect(missingCharacters).toEqual([]);
    expect(pages[1]!.text).toContain("ñandú 3");
    expect(pages[2]!.text.startsWith("ñandú ")).toBe(true);
    for (const text of texts) {
      expect(packed(pages[2]!.text).split(packed(text)).length).toBeGreaterThan(2);
    }
  });

  test("DC-05.3 a character no font has is a box that copies as itself, and the cover says so", async () => {
    const document = onlineShop();
    document.schema.tables[0]!.comment = "漢字 and 漢";
    const { file, missingCharacters } = await write(document);
    const { pages } = await readPdf(file);
    expect(missingCharacters).toEqual(["字", "漢"]);
    expect(pages[0]!.text).toContain("2 characters are not in this file's fonts");
    expect(pages[0]!.text).toContain("U+5B57, U+6F22");
    expect(packed(pages[2]!.text)).toContain("漢字and漢");
  });

  test("DC-05.3 every font of the file is embedded", async () => {
    const document = everyField();
    document.schema.tables[0]!.comment = "Привет → café";
    const { file } = await write(document);
    const raw = new TextDecoder("latin1").decode(await file.arrayBuffer());
    const descriptors = raw.match(/\/Type \/FontDescriptor [^\n]*/g) ?? [];
    expect(descriptors.length).toBe(raw.split("/Subtype /Type0").length - 1);
    for (const descriptor of descriptors) {
      expect(descriptor).toMatch(/\/FontName \/[A-Z]{6}\+\w[\w-]* .*\/FontFile2 \d+ 0 R/);
    }
    const fonts = (await readPdf(file)).pages.flatMap((page) => page.fonts);
    expect(new Set(fonts.map(({ name }) => name)).size).toBe(descriptors.length);
    expect(fonts.every(({ isEmbedded }) => isEmbedded)).toBe(true);
  });

  test("DC-05.3 the contents and the foreign keys link to their tables' pages", async () => {
    const { file, description } = await write(onlineShop());
    const { pages } = await readPdf(file);
    const pageOf = ({ name }: { name: string }) =>
      description.tables.findIndex((table) => table.name === name) + 3;
    const contentsLinks = new Set(pages[1]!.links.map(({ pageNumber }) => pageNumber));
    expect([...contentsLinks].toSorted((first, second) => first - second)).toEqual(
      description.tables.map(pageOf),
    );
    for (const table of description.tables) {
      const expected = [
        // The FK of the column's row, then the lists of relationships.
        ...table.columns.flatMap(({ references }) => references.map((to) => pageOf(to.table))),
        ...[...table.references, ...table.referencedBy].map((to) => pageOf(to.otherTable)),
      ];
      const linked = pages[pageOf(table) - 1]!.links.map(({ pageNumber }) => pageNumber);
      expect(linked).toEqual(expected);
    }
  });

  test("DC-05.3 the build has every font file, and English loads only the Latin ones", async () => {
    const fileNames = new Set(
      Object.values(fontSourcesByStyle).flatMap((sources) =>
        sources.map(({ fileName }) => fileName),
      ),
    );
    expect(Object.keys(fontAddresses).toSorted()).toEqual([...fileNames].toSorted());
    for (const [fileName, address] of Object.entries(fontAddresses)) {
      expect(address).toContain(`${fileName}.woff`);
      const family = fileName.match(/^(?:ibm-plex-(?:sans|mono)|noto-sans-math)/)![0];
      expect(existsSync(new URL(`${family}/files/${fileName}.woff`, fontsFolder))).toBe(true);
    }
    const { loadedFonts } = await write(onlineShop());
    expect(loadedFonts.toSorted()).toEqual([
      "ibm-plex-mono-latin-400-normal",
      "ibm-plex-sans-latin-400-normal",
      "ibm-plex-sans-latin-600-normal",
    ]);
  });

  test("EX-09.2 a scope has its tables and names no other", async () => {
    const document = onlineShop();
    const scopeNames = ["orders", "users", "payments"];
    const tableIds = document.schema.tables
      .filter(({ name }) => scopeNames.includes(name))
      .map(({ id }) => id);
    const { file } = await write(documentInScope(document, tableIds));
    const { pages } = await readPdf(file);
    expect(pages).toHaveLength(scopeNames.length + 2);
    expect(pages[0]!.text).toContain("Tables: 3");
    const words = new Set(pages.flatMap(({ text }) => text.split(/[^\w]+/)));
    for (const { name } of document.schema.tables) {
      expect([name, words.has(name)]).toEqual([name, scopeNames.includes(name)]);
    }
  });

  test("DC-05.1 the same diagram on the same day gives the same bytes, and tells its progress", async () => {
    const steps: DataDictionaryProgress[] = [];
    const [first, second] = [
      await write(everyField(), (progress) => steps.push(progress)),
      await write(everyField()),
    ];
    expect(new Uint8Array(await first.file.arrayBuffer())).toEqual(
      new Uint8Array(await second.file.arrayBuffer()),
    );
    expect(steps).toEqual([1, 2, 3, 4].map((writtenTables) => ({ writtenTables, tableCount: 4 })));
  });

  test("DC-05.1 a diagram without tables is a cover and empty contents", async () => {
    const { file } = await write(documentInScope(onlineShop(), []));
    const { pages } = await readPdf(file);
    expect(pages).toHaveLength(2);
    expect(pages[1]!.text).toContain("This diagram has no tables yet.");
  });
});
