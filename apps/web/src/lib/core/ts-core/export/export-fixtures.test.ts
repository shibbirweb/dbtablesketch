// The shared export fixtures (packages/core-protocol/fixtures/export/): what the `export` request
// gives back for each valid file format fixture, per format and scope, and the SQL export of the
// diagram each SQL import fixture opens as (`sql-import/`). The Rust core's test
// (crates/dbtablesketch-core/tests/export_fixtures.rs) opens the same diagrams, sends the same
// requests and compares its answers with these files byte for byte (CR-03.7, CR-03.8).
// `WRITE_EXPORT_FIXTURES=1` rewrites the files from this core.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import type { ExportFormat, Scope } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { markdownHardDiagram } from "./markdown-ai-hard-cases";
import { sqlserverHardCases } from "./sqlserver-hard-cases";

type ExportRequest = { format: ExportFormat; scope: Scope; options: Record<string, unknown> };

type ExportEntry = ExportRequest & { filename: string; mime: string; text: string };

const validFixturesFolder = new URL(
  "../../../../../../../packages/file-format/fixtures/valid/",
  import.meta.url,
);

const exportFixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/export/",
  import.meta.url,
);

const onlineShopFixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/online-shop/",
  import.meta.url,
);

const sqlImportFixturesFolder = new URL("../import/sql/fixtures/", import.meta.url);

/** The SQL import fixtures, by path, with the dialect each one opens in. */
const sqlImportFixtures = JSON.parse(
  readFileSync(
    new URL(
      "../../../../../../../packages/core-protocol/fixtures/sql-statements/statement-lines.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as Record<string, { dialect: string }>;

const isWritingFixtures = process.env.WRITE_EXPORT_FIXTURES === "1";

/** The Sales group of `every-field`: it brings customers, orders, its note, their enum and schema. */
const salesGroupId = "01a2291d-7571-7140-82f0-63944edbbcb4";
const tagsTableId = "01a2291d-7571-7156-a7b6-d1ce6525eb8d";
const looseNoteId = "01a2291d-7571-715b-aa06-dc34ffeeda87";
/** The posts table of `blog`: alone it leaves out its relationship to users. */
const postsTableId = "01a2291d-7571-713b-bbb7-9ca1f3ea590a";

const transactionalDialects = ["postgresql", "sqlite", "sqlserver"];

/** Every SQL option on; a transaction only where the dialect runs DDL in one. */
function everySqlOption(dialect: string): Record<string, unknown> {
  return {
    include_records: true,
    include_drop_statements: true,
    include_comments: true,
    ...(transactionalDialects.includes(dialect) ? { wrap_in_transaction: true } : {}),
  };
}

/** The online shop in each dialect (`fixtures/online-shop/`), as Markdown for AI (EX-10.4) and SQL. */
const onlineShopDialects = ["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"];

/** Two tables of the online shop with foreign keys to each other and to tables outside. */
const orderTableIds = ["orders", "order_items"];

/** The requests of each case, named after its diagram in the valid file format fixtures. */
const exportRequestsByCase: Record<string, ExportRequest[]> = {
  blog: [
    { format: "json", scope: "all", options: {} },
    { format: "dbml", scope: "all", options: {} },
    { format: "dbml", scope: { ids: [postsTableId] }, options: {} },
    { format: "sql", scope: "all", options: {} },
    { format: "sql", scope: "all", options: everySqlOption("postgresql") },
    { format: "sql", scope: { ids: [postsTableId] }, options: {} },
    { format: "markdown_ai", scope: "all", options: {} },
    { format: "markdown_ai", scope: { ids: [postsTableId] }, options: {} },
  ],
  empty: [
    { format: "json", scope: "all", options: {} },
    { format: "dbml", scope: "all", options: {} },
    { format: "sql", scope: "all", options: {} },
    { format: "sql", scope: "all", options: everySqlOption("mysql") },
    { format: "markdown_ai", scope: "all", options: {} },
  ],
  "every-field": [
    { format: "json", scope: "all", options: {} },
    { format: "json", scope: { ids: [salesGroupId] }, options: {} },
    { format: "json", scope: { ids: [tagsTableId, looseNoteId] }, options: {} },
    { format: "dbml", scope: "all", options: {} },
    { format: "dbml", scope: { ids: [salesGroupId] }, options: {} },
    { format: "dbml", scope: { ids: [tagsTableId, looseNoteId] }, options: {} },
    { format: "sql", scope: "all", options: {} },
    { format: "sql", scope: "all", options: everySqlOption("postgresql") },
    { format: "sql", scope: "all", options: { include_comments: false } },
    { format: "sql", scope: { ids: [salesGroupId] }, options: {} },
    { format: "markdown_ai", scope: "all", options: {} },
    { format: "markdown_ai", scope: { ids: [salesGroupId] }, options: {} },
    { format: "markdown_ai", scope: { ids: [tagsTableId, looseNoteId] }, options: {} },
  ],
};

/** The diagrams made for a hard case, each as a file, so the Rust core opens the same one. */
const hardDiagrams = {
  "markdown-hard-text": markdownHardDiagram(),
  "sqlserver-hard-cases": sqlserverHardCases(),
};

function hardDiagramFile(caseName: keyof typeof hardDiagrams): URL {
  return new URL(`diagrams/${caseName}.dbts.json`, exportFixturesFolder);
}

function onlineShopRequests(dialect: string): ExportRequest[] {
  return [
    { format: "markdown_ai", scope: "all", options: {} },
    { format: "markdown_ai", scope: { ids: orderTableIds }, options: {} },
    { format: "sql", scope: "all", options: everySqlOption(dialect) },
  ];
}

/** Every case with the file its diagram is in. */
const exportCases: { caseName: string; diagramFile: URL; exportRequests: ExportRequest[] }[] = [
  ...Object.entries(exportRequestsByCase).map(([caseName, exportRequests]) => ({
    caseName,
    diagramFile: new URL(`${caseName}.dbts.json`, validFixturesFolder),
    exportRequests,
  })),
  ...onlineShopDialects.map((dialect) => ({
    caseName: `online-shop-${dialect}`,
    diagramFile: new URL(`${dialect}.dbts.json`, onlineShopFixturesFolder),
    exportRequests: onlineShopRequests(dialect),
  })),
  {
    caseName: "markdown-hard-text",
    diagramFile: hardDiagramFile("markdown-hard-text"),
    exportRequests: [
      { format: "markdown_ai", scope: "all", options: {} },
      { format: "markdown_ai", scope: { ids: ["t-lines"] }, options: {} },
    ],
  },
  {
    caseName: "sqlserver-hard-cases",
    diagramFile: hardDiagramFile("sqlserver-hard-cases"),
    exportRequests: [
      { format: "sql", scope: "all", options: everySqlOption("sqlserver") },
      { format: "sql", scope: "all", options: {} },
      { format: "sql", scope: "all", options: { include_comments: false } },
    ],
  },
];

/** The answers to `exportRequests` with the file at `fileUrl` open. */
async function exportEntries(
  fileUrl: URL,
  exportRequests: ExportRequest[],
): Promise<ExportEntry[]> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  const bytes = readFileSync(fileUrl);
  await client.request("open", { bytes: bytes.slice().buffer as ArrayBuffer });
  const entries: ExportEntry[] = [];
  for (const exportRequest of exportRequests) {
    const exported = await client.request("export", exportRequest);
    entries.push({
      ...exportRequest,
      filename: exported.filename,
      mime: exported.mime,
      text: new TextDecoder().decode(exported.bytes),
    });
  }
  return entries;
}

/** Writes the entries when asked, then checks the file holds exactly them. */
function checkExportFile(exportFile: URL, entries: ExportEntry[]): void {
  const fileText = `${JSON.stringify(entries, null, 2)}\n`;
  if (isWritingFixtures) {
    writeFileSync(exportFile, fileText);
  }
  expect(readFileSync(exportFile, "utf8")).toBe(fileText);
}

describe("shared export fixtures", () => {
  for (const caseName of ["markdown-hard-text", "sqlserver-hard-cases"] as const) {
    test(`the diagram file of ${caseName} is the hard diagram`, () => {
      const file = hardDiagramFile(caseName);
      const fileText = `${JSON.stringify(hardDiagrams[caseName], null, 2)}\n`;
      if (isWritingFixtures) {
        mkdirSync(new URL("./", file), { recursive: true });
        writeFileSync(file, fileText);
      }
      expect(readFileSync(file, "utf8")).toBe(fileText);
    });
  }

  for (const { caseName, diagramFile, exportRequests } of exportCases) {
    test(`the export file of ${caseName} matches the export request`, async () => {
      const entries = await exportEntries(diagramFile, exportRequests);
      checkExportFile(new URL(`${caseName}.json`, exportFixturesFolder), entries);
    });
  }

  for (const [fixturePath, { dialect }] of Object.entries(sqlImportFixtures)) {
    test(`the SQL export of the diagram ${fixturePath} opens as matches the export request`, async () => {
      const entries = await exportEntries(new URL(fixturePath, sqlImportFixturesFolder), [
        { format: "sql", scope: "all", options: {} },
        { format: "sql", scope: "all", options: everySqlOption(dialect) },
      ]);
      const caseName = fixturePath.replaceAll("/", "-");
      checkExportFile(new URL(`sql-import/${caseName}.json`, exportFixturesFolder), entries);
    });
  }
});
