// DBML export: the scope written by the same DBML writer the clipboard uses for plain text.
import { writeDbml } from "../dbml/write-dbml";
import { exportFileName } from "./export-file-name";
import type { Exporter } from "./exporter";

export const dbmlExporter: Exporter = {
  format: "dbml",
  write: ({ document }) => ({
    filename: exportFileName(document.name, ".dbml"),
    mime: "text/plain",
    content: writeDbml(document.schema),
  }),
};
