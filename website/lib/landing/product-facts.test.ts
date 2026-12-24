// The landing page's facts against the app's own registries (WS-02.3): a database or format the
// app adds or drops fails here until product-facts.ts says the same. Only plain TypeScript
// registries are imported, never Svelte components.
import { expect, test } from "bun:test";

import { importers } from "../../../apps/web/src/lib/core/ts-core/import/index";
import { flavorOfDialect } from "../../../apps/web/src/lib/core/ts-core/import/sql/sql-importer";
import { importSourceKinds } from "../../../apps/web/src/lib/features/canvas-ui/import-dialog/import-source";
import {
  coreWrittenFormats,
  pageWrittenFormats,
  sqlFormatDialects,
} from "../../../apps/web/src/lib/features/import-export/editor-written-formats";
import { exportFormats as exportRegistry } from "../../../apps/web/src/lib/features/import-export/export-formats";
import { switchableDialects } from "../../../apps/web/src/lib/features/shell/switchable-dialects";
import { editorMessages } from "../../../apps/web/src/lib/i18n/editor-messages";
import { messages } from "../../../apps/web/src/lib/i18n/en";
import {
  designDatabases,
  exportFormats,
  importFormats,
  importSources,
  namesInSentence,
  productCounts,
  sqlExportDatabases,
  sqlImportDatabases,
  supportedDatabases,
} from "./product-facts";

function idsOf(entries: readonly { id: string }[]): string[] {
  return entries.map((entry) => entry.id).sort();
}

/**
 * The databases the editor writes SQL for, by the dialects of the registry's SQL formats: a format's
 * own id is not always its dialect's (`sqlServer` writes `sqlserver`).
 */
function writtenSqlDatabaseIds(): string[] {
  return exportRegistry
    .filter((format) => format.category === "sql")
    .flatMap((format) => sqlFormatDialects[format.id] ?? [])
    .sort();
}

test("WS-02.3 a new diagram is drawn for the databases the status bar switches between", () => {
  // The New diagram dialog's list (create-new-diagram.ts) loads storage modules the website
  // cannot type-check, so the status bar's list stands for it; both are MySQL, MariaDB,
  // PostgreSQL, SQLite and SQL Server.
  expect(idsOf(designDatabases)).toEqual([...switchableDialects].sort());
});

test("WS-02.3 the databases are every one the editor draws for, imports or exports", () => {
  const workingIds = new Set([
    ...switchableDialects,
    ...Object.keys(flavorOfDialect),
    ...writtenSqlDatabaseIds(),
  ]);
  expect(idsOf(supportedDatabases)).toEqual([...workingIds].sort());
  const dialectNames: Record<string, string> = messages.dialectNames;
  for (const database of supportedDatabases) {
    expect(database.name).toBe(dialectNames[database.id] ?? "");
  }
});

test("WS-02.3 SQL import reads the databases the importer has rules for", () => {
  expect(idsOf(sqlImportDatabases)).toEqual(Object.keys(flavorOfDialect).sort());
});

test("WS-02.3 the import formats are the ones the import dialog names", () => {
  expect(idsOf(importFormats)).toEqual(Object.keys(editorMessages.importDialog.formats).sort());
  // DBML is read by the Rust core only, so the TypeScript registry lacks it.
  expect(idsOf(importFormats)).toEqual(
    ["dbml", ...importers.map((importer) => importer.format)].sort(),
  );
});

test("WS-02.3 the import sources are the ones the import dialog offers", () => {
  expect(importSources.map((source) => source.id)).toEqual([...importSourceKinds]);
});

test("WS-02.3 SQL export writes the registry's SQL formats the editor can write", () => {
  expect(idsOf(sqlExportDatabases)).toEqual(writtenSqlDatabaseIds());
});

test("WS-02.3 the export formats are what the real editor writes, SQL counted once", () => {
  const hasSql = exportRegistry.some(
    (format) => format.category === "sql" && (sqlFormatDialects[format.id] ?? []).length > 0,
  );
  const writtenIds = [
    ...(hasSql ? ["sql"] : []),
    ...exportRegistry
      .filter(
        (format) =>
          coreWrittenFormats[format.id] !== undefined ||
          pageWrittenFormats.includes(format.id) ||
          format.category === "image",
      )
      .map((format) => format.id),
  ];
  expect(idsOf(exportFormats)).toEqual(writtenIds.sort());

  const formatNames: Record<string, string> = editorMessages.exportDialog.formats;
  for (const format of exportFormats.filter((candidate) => candidate.id !== "sql")) {
    expect(format.name).toBe(formatNames[format.id] ?? "");
  }
});

test("WS-02.3 the counts are the lengths of the lists they link to", () => {
  expect(productCounts).toEqual({
    databases: supportedDatabases.length,
    importFormats: importFormats.length,
    exportFormats: exportFormats.length,
  });
});

test("WS-02.3 names read as a sentence", () => {
  expect(namesInSentence(sqlImportDatabases)).toBe(
    "MySQL, MariaDB, PostgreSQL, SQLite or SQL Server",
  );
  expect(namesInSentence(designDatabases)).toBe("MySQL, MariaDB, PostgreSQL, SQLite or SQL Server");
  expect(namesInSentence(supportedDatabases, "and")).toBe(
    "MySQL, MariaDB, PostgreSQL, SQLite and SQL Server",
  );
  expect(namesInSentence([supportedDatabases[0]!])).toBe("MySQL");
});
