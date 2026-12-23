// The exporter registry (09-core-interface.md, Export): one exporter per format. A new format is
// a new exporter here, never a growing match; `hello` lists them as `export:<format>`.
import type { ExportFormat } from "@dbtablesketch/core-protocol";

import { blueprintExporter } from "./blueprint/blueprint-exporter";
import { dbmlExporter } from "./dbml-exporter";
import type { Exporter } from "./exporter";
import { jsonExporter } from "./json-exporter";
import { laravelExporter } from "./laravel/laravel-exporter";
import { markdownAiExporter } from "./markdown-ai-exporter";
import { sqlExporter } from "./sql/sql-exporter";

export const exporters: readonly Exporter[] = [
  sqlExporter,
  jsonExporter,
  dbmlExporter,
  markdownAiExporter,
  laravelExporter,
  blueprintExporter,
];

export function exporterFor(format: ExportFormat): Exporter | undefined {
  return exporters.find((exporter) => exporter.format === format);
}
