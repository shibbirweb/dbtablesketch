// What every importer gives back (09-core-interface.md, Import): the parsed objects as a clipboard
// payload, so `import.apply` adds them through `objects.paste` (new ids, one undo step), plus the
// warnings and skipped statements for the import log (IM-04).
import type { Dialect, Id, InputFormat, ReferentialAction } from "@dbtablesketch/core-protocol";

import type { ClipboardPayload } from "../clipboard";
import type { CoreJob } from "../core-job";

export type ImportWarning = { line: number | null; message: string };
export type SkippedStatement = { line: number | null; statement: string };

/** A foreign key whose table is looked up by name: its own side is found, the other as written. */
export type ImportedForeignKey = {
  line: number;
  name: string | null;
  /** Its table and columns, by their ids in the parsed schema. */
  from_table_id: Id;
  from_column_ids: Id[];
  /** Columns it names on its own table that the table does not have. */
  missing_from_columns: string[];
  /** The referenced table's schema as written, or null when none is written. */
  to_schema: string | null;
  to_table: string;
  /** Null when no columns are written: the referenced table's primary key. */
  to_columns: string[] | null;
  on_delete: ReferentialAction | null;
  on_update: ReferentialAction | null;
};

export type ParsedImport = {
  format: InputFormat;
  /** The dialect the input was read as (IM-02.1): chosen, detected or the file's own. */
  dialect: Dialect;
  payload: ClipboardPayload;
  warnings: ImportWarning[];
  skipped: SkippedStatement[];
  /** Foreign keys to tables that are not in the input; they can be on the canvas (IM-13). */
  outside_foreign_keys: ImportedForeignKey[];
};

export type ImportInput = {
  /** The input as text (UTF-8, byte order mark removed). */
  text: string;
  /** The raw bytes, for importers that read them directly. */
  bytes: ArrayBuffer;
  /** The dialect the user chose, or null to detect it. */
  dialect: Dialect | null;
  /** The open diagram's dialect, used when the input does not show its own; null for `open`. */
  diagramDialect: Dialect | null;
};

export type Importer = {
  format: InputFormat;
  /** Whether the text looks like this format (IM-02 detection); checked in registry order. */
  detects: (text: string) => boolean;
  /**
   * Parses the input; fails with a CoreFailure (`parse_error` when it cannot be read). Long
   * parses report progress through the job, which also stops them when they are cancelled.
   */
  parse: (input: ImportInput, job: CoreJob) => Promise<ParsedImport>;
};
