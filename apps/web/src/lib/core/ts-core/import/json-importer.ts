// Importing our own `.dbts.json` files into the open diagram (IM-02, EX-06.1): the file is read by
// @dbtablesketch/file-format (older versions are upgraded, a newer one is refused here, since its
// unknown fields would be dropped), and every object comes along with its layout.
import { readDiagramFile } from "@dbtablesketch/file-format";

import { clipboardFormat, clipboardFormatVersion } from "../clipboard";
import { CoreFailure } from "../core-failure";
import type { Importer } from "./importer";

export const jsonImporter: Importer = {
  format: "dbtablesketch",
  detects: (text) => {
    const start = text.trimStart();
    return start.startsWith("{") && /"format"\s*:\s*"dbtablesketch"/.test(start.slice(0, 2048));
  },
  parse: async ({ bytes }) => {
    const read = readDiagramFile(bytes);
    if (!read.ok) {
      throw new CoreFailure("parse_error", read.problem.message, {
        problem: read.problem.code,
        problems: read.problem.details,
      });
    }
    if (read.readOnly) {
      throw new CoreFailure(
        "unsupported",
        "This file comes from a newer version of DBTableSketch, so it cannot be imported; open it instead",
      );
    }
    const diagram = read.diagram;
    return {
      format: "dbtablesketch",
      dialect: diagram.dialect,
      payload: {
        format: clipboardFormat,
        format_version: clipboardFormatVersion,
        dialect: diagram.dialect,
        schema: diagram.schema,
        layout: diagram.layout,
      },
      warnings: read.warnings.map((message) => ({ line: null, message })),
      skipped: [],
      outside_foreign_keys: [],
    };
  },
};
