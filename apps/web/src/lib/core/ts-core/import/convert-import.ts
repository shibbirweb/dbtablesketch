// Our own files take the open diagram's dialect (IM-11.4): the parsed objects are converted as a
// dialect change converts a diagram (DB-14), and each column without an exact match is a line of the
// import log. SQL keeps its types as written (D9 of the import-into-diagram plan).
import type { Diagram, Dialect, Id } from "@dbtablesketch/core-protocol";

import { ChangeRecorder } from "../change-recorder";
import { changeDialect } from "../dialect-conversion/change-dialect";
import { findDialectConversion } from "../dialect-conversion/dialect-conversions";
import { ChangeTracker } from "../operations/operation-context";
import type { ImportWarning, ParsedImport } from "./importer";

export const dialectNames: Record<Dialect, string> = {
  mysql: "MySQL",
  mariadb: "MariaDB",
  postgresql: "PostgreSQL",
  sqlserver: "SQL Server",
  sqlite: "SQLite",
};

export type ConvertedImport = { parsed: ParsedImport; warnings: ImportWarning[] };

/**
 * The parsed import in the diagram's dialect; the same import when nothing is to convert: another
 * format, the same dialect or a pair without a conversion.
 */
export function convertImport(
  parsed: ParsedImport,
  document: Diagram,
  newId: () => Id,
): ConvertedImport {
  const { dialect } = document;
  if (parsed.format !== "dbtablesketch" || !findDialectConversion(parsed.dialect, dialect)) {
    return { parsed, warnings: [] };
  }
  const { schema, layout } = structuredClone(parsed.payload);
  const imported: Diagram = {
    ...document,
    dialect: parsed.dialect,
    settings: structuredClone(document.settings),
    schema,
    layout,
  };
  const report = changeDialect(
    { document: imported, recorder: new ChangeRecorder(), change: new ChangeTracker(), newId },
    dialect,
  );
  return {
    parsed: { ...parsed, dialect, payload: { ...parsed.payload, dialect, schema, layout } },
    // The words the Issues panel has for a dialect change (`columnWithoutExactMatch`).
    warnings: report.columns_without_exact_match.map((column) => {
      const columnLabel = `${column.table_name}.${column.column_name}`;
      return {
        line: null,
        message:
          column.old_type === column.new_type
            ? `${columnLabel} keeps ${column.old_type}, which has no exact match in ${dialectNames[dialect]}`
            : `${columnLabel} changed from ${column.old_type} to ${column.new_type}, the nearest ${dialectNames[dialect]} type`,
      };
    }),
  };
}
