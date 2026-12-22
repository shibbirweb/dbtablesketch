// JSON export (EX-06.1): the full `.dbts.json` document of the scope, written exactly the way
// saving writes it, so importing or opening it gives the same diagram. A diagram from a newer
// format_version (open read-only) is refused: writing it would drop the fields this version does
// not know (06-data-model.md, File format).
import {
  currentFormatVersion,
  diagramFileName,
  fileMimeType,
  writeDiagramFile,
} from "@dbtablesketch/file-format";

import { CoreFailure } from "../core-failure";
import type { Exporter } from "./exporter";

export const jsonExporter: Exporter = {
  format: "json",
  write: ({ document }) => {
    if (document.format_version !== currentFormatVersion) {
      throw new CoreFailure(
        "unsupported",
        "This diagram comes from a newer version of DBTableSketch, so it cannot be written as JSON here; export it as SQL or DBML instead",
      );
    }
    return {
      filename: diagramFileName(document.name),
      mime: fileMimeType,
      content: writeDiagramFile(document),
    };
  },
};
