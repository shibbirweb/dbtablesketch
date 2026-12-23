// Importing our own `.dbts.json` files into the open diagram (IM-02, EX-06.1): the file is read by
// @dbtablesketch/file-format (older versions are upgraded, a newer one is refused, since its unknown
// fields would be dropped), and every object comes along with its layout.
import { currentFormatVersion, readDiagramFile } from "@dbtablesketch/file-format";

import { clipboardFormat, clipboardFormatVersion } from "../clipboard";
import { CoreFailure } from "../core-failure";
import type { Importer } from "./importer";

/** A newer file, whether it could be shown or not (IM-11.5). */
function newerFileFailure(text: string): CoreFailure {
  const { format_version: version } = JSON.parse(text) as { format_version: number };
  return new CoreFailure(
    "unsupported",
    `This file was saved by a newer version of DBTableSketch (file format version ${version}; this app reads up to version ${currentFormatVersion}), so it cannot be imported. Update DBTableSketch to import it.`,
  );
}

export const jsonImporter: Importer = {
  format: "dbtablesketch",
  detects: (text) => {
    const start = text.trimStart();
    return start.startsWith("{") && /"format"\s*:\s*"dbtablesketch"/.test(start.slice(0, 2048));
  },
  parse: async ({ text, bytes }) => {
    const read = readDiagramFile(bytes);
    if (read.ok ? read.readOnly : read.problem.code === "unreadable_newer_version") {
      throw newerFileFailure(text);
    }
    if (!read.ok) {
      const { code, message, details } = read.problem;
      const [firstProblem] = details;
      throw new CoreFailure(
        "parse_error",
        code === "invalid_document" && firstProblem !== undefined
          ? `${message} First problem: ${firstProblem}`
          : message,
        { problem: code, problems: details },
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
