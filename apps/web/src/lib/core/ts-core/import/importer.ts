// What every importer gives back (09-core-interface.md, Import): the parsed objects as a clipboard
// payload, so `import.apply` adds them through `objects.paste` (new ids, one undo step), plus the
// warnings and skipped statements for the import log (IM-04).
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

import type { ClipboardPayload } from "../clipboard";

export type ImportWarning = { line: number | null; message: string };
export type SkippedStatement = { line: number | null; statement: string };

export type ParsedImport = {
  format: InputFormat;
  payload: ClipboardPayload;
  warnings: ImportWarning[];
  skipped: SkippedStatement[];
};

export type ImportInput = {
  /** The input as text (UTF-8, byte order mark removed). */
  text: string;
  /** The raw bytes, for importers that read them directly. */
  bytes: ArrayBuffer;
  /** The dialect the user chose, or the open diagram's dialect. */
  dialect: Dialect;
};

export type Importer = {
  format: InputFormat;
  /** Whether the text looks like this format (IM-02 detection); checked in registry order. */
  detects: (text: string) => boolean;
  /** Parses the input; throws a CoreFailure with `parse_error` when it cannot be read. */
  parse: (input: ImportInput) => ParsedImport;
};
