// What every exporter takes and gives back (09-core-interface.md, Export): the diagram cut to
// the export scope, the request's options, and the text with its file name and media type.
import type { Diagram, ExportFormat } from "@dbtablesketch/core-protocol";

export type ExportInput = {
  /** The diagram with only the objects in the scope (EX-01.2). */
  document: Diagram;
  /** The diagram before the cut, for what a scope names outside itself (EX-10.5). */
  wholeDocument: Diagram;
  options: Record<string, unknown>;
};

export type ExportOutput = { filename: string; mime: string; text: string };

export type Exporter = {
  format: ExportFormat;
  /** Writes the export; fails with a CoreFailure for options or a dialect it cannot write. */
  write: (input: ExportInput) => ExportOutput;
};
