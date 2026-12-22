// What every exporter takes and gives back (09-core-interface.md, Export): the diagram cut to
// the export scope, the request's options and time, and the text or the files it gives, with the
// file name and media type.
import type { Diagram, ExportFormat } from "@dbtablesketch/core-protocol";

export type ExportInput = {
  /** The diagram with only the objects in the scope (EX-01.2). */
  document: Diagram;
  /** The diagram before the cut, for what a scope names outside itself (EX-10.5). */
  wholeDocument: Diagram;
  options: Record<string, unknown>;
  /** The time of the export, in milliseconds since 1970, from the core's clock. */
  exportedAt: number;
};

/** One file of an export that gives several. */
export type ExportedFile = {
  /** The path inside the zip, with `/` between folders. */
  path: string;
  text: string;
};

export type ExportOutput = {
  filename: string;
  /** The media type of a text; several files always travel as `application/zip`. */
  mime: string;
  /** One text, or the files that leave the core as one zip, in this order. */
  content: string | readonly ExportedFile[];
};

export type Exporter = {
  format: ExportFormat;
  /** Writes the export; fails with a CoreFailure for options or a dialect it cannot write. */
  write: (input: ExportInput) => ExportOutput;
};
