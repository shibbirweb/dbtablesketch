// Which registry formats the real editor writes (EX-01), as plain data: the editor's export
// source reads it, and so does the website's facts test (WS-02.3), which cannot load the export
// source's canvas and image modules.
import type { ExportFormat as CoreExportFormat, Dialect } from "@dbtablesketch/core-protocol";

/** The diagram dialects each SQL format can be written from: only its own (types stay as they are). */
export const sqlFormatDialects: Record<string, Dialect[]> = {
  mysql: ["mysql"],
  mariadb: ["mariadb"],
  postgresql: ["postgresql"],
  sqlite: ["sqlite"],
};

/** The registry's text formats the core writes as they are. */
export const coreTextFormats: Record<string, CoreExportFormat> = {
  json: "json",
  dbml: "dbml",
  markdownForAi: "markdown_ai",
};
