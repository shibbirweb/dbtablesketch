// The landing page's facts against the app's own registries (WS-02.3): a database or format the
// app adds or drops fails here until product-facts.ts says the same. Only plain TypeScript
// registries are imported, never Svelte components.
import { expect, test } from "bun:test";

import { dialects } from "../../../apps/web/src/lib/core/ts-core/field-checks";
import { importers } from "../../../apps/web/src/lib/core/ts-core/import/index";
import { flavorOfDialect } from "../../../apps/web/src/lib/core/ts-core/import/sql/sql-importer";
import {
  coreTextFormats,
  sqlFormatDialects,
} from "../../../apps/web/src/lib/features/import-export/editor-written-formats";
import { exportFormats as exportRegistry } from "../../../apps/web/src/lib/features/import-export/export-formats";
import { messages } from "../../../apps/web/src/lib/i18n/en";
import type { Dialect } from "../../../packages/core-protocol/src/model";
import {
  namesInSentence,
  exportFormats,
  importFormats,
  productCounts,
  sqlExportDatabases,
  sqlImportDatabases,
  supportedDatabases,
} from "./product-facts";

/** Every dialect once: the type checker fails here when the protocol adds or drops one. */
const everyDialect = {
  mysql: true,
  mariadb: true,
  postgresql: true,
  sqlserver: true,
  sqlite: true,
} satisfies Record<Dialect, true>;

function idsOf(entries: readonly { id: string }[]): string[] {
  return entries.map((entry) => entry.id).sort();
}

test("WS-02.3 the databases are the core's dialects, with the app's names", () => {
  expect(idsOf(supportedDatabases)).toEqual([...dialects].sort());
  expect(idsOf(supportedDatabases)).toEqual(Object.keys(everyDialect).sort());
  const dialectNames: Record<string, string> = messages.dialectNames;
  for (const database of supportedDatabases) {
    expect(database.name).toBe(dialectNames[database.id] ?? "");
  }
});

test("WS-02.3 SQL import reads the databases the importer has rules for", () => {
  expect(idsOf(sqlImportDatabases)).toEqual(Object.keys(flavorOfDialect).sort());
});

test("WS-02.3 the import formats are the importer registry's formats", () => {
  expect(idsOf(importFormats)).toEqual(importers.map((importer) => importer.format).sort());
});

test("WS-02.3 SQL export writes the registry's SQL formats the editor can write", () => {
  const writtenSqlIds = exportRegistry
    .filter(
      (format) => format.category === "sql" && (sqlFormatDialects[format.id] ?? []).length > 0,
    )
    .map((format) => format.id);
  expect(idsOf(sqlExportDatabases)).toEqual(writtenSqlIds.sort());
});

test("WS-02.3 the export formats are what the real editor writes, SQL counted once", () => {
  const hasSql = exportRegistry.some(
    (format) => format.category === "sql" && (sqlFormatDialects[format.id] ?? []).length > 0,
  );
  const writtenIds = [
    ...(hasSql ? ["sql"] : []),
    ...exportRegistry
      .filter((format) => coreTextFormats[format.id] !== undefined || format.category === "image")
      .map((format) => format.id),
  ];
  expect(idsOf(exportFormats)).toEqual(writtenIds.sort());

  const formatNames: Record<string, string> = messages.exportDialog.formats;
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
  expect(namesInSentence(sqlImportDatabases)).toBe("MySQL, MariaDB or PostgreSQL");
  expect(namesInSentence(supportedDatabases, "and")).toBe(
    "MySQL, MariaDB, PostgreSQL, SQL Server and SQLite",
  );
  expect(namesInSentence([supportedDatabases[0]!])).toBe("MySQL");
});
