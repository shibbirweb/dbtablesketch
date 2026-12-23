// The importer registry (CR-02.1, IM-02): one importer per input format. A new format is a new
// importer here, never a growing match. Detection asks each importer in this order.
import type { InputFormat } from "@dbtablesketch/core-protocol";

import type { Importer } from "./importer";
import { jsonImporter } from "./json-importer";
import { railsImporter } from "./rails/rails-importer";
import { sqlImporter } from "./sql/sql-importer";

export const importers: readonly Importer[] = [jsonImporter, railsImporter, sqlImporter];

/** The largest input `import.parse` reads in Phase 1 (IM-06.2), checked before parsing. */
export const largestImportBytes = 10 * 1024 * 1024;

export function importerFor(format: InputFormat): Importer | undefined {
  return importers.find((importer) => importer.format === format);
}

/** The importer whose format the text looks like, or undefined. */
export function detectImporter(text: string): Importer | undefined {
  return importers.find((importer) => importer.detects(text));
}
