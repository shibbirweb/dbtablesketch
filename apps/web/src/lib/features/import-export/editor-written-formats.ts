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
  sqlServer: ["sqlserver"],
};

/** The registry's formats whose file, text or zip, the core writes itself. */
export const coreWrittenFormats: Record<string, CoreExportFormat> = {
  json: "json",
  dbml: "dbml",
  markdownForAi: "markdown_ai",
  laravelMigrations: "laravel",
  laravelBlueprint: "laravel_blueprint",
  adonisMigrations: "adonis",
};

/** The registry's formats that the page writes from the whole document, not from the core. */
export const pageWrittenFormats: readonly string[] = ["dataDictionaryPdf"];
