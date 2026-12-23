// The port the import dialog reads and applies through (IM-01 to IM-04, D12 of the core-handoff
// plan): the design preview and the real editor each supply one, so both share `ImportFlow` and
// the dialog. Each reading is kept by the core until it is applied or discarded.
import type { Dialect, InputFormat, RequestResult } from "@dbtablesketch/core-protocol";

/** Where Source takes a schema from (IM-14.1), in the order the dialog offers them. */
export const importSourceKinds = ["paste", "upload", "github"] as const;

export type ImportSourceKind = (typeof importSourceKinds)[number];

/** What the core read from the input: format, dialect, counts, log and name clashes. */
export type ImportReading = RequestResult<"import.parse">;

/**
 * The formats read as a database's own: the dialog offers a dialect for them, and it is kept when
 * the input is read again as another of them (IM-02.1, IM-10.7).
 */
export const formatsWithDialect: readonly InputFormat[] = ["sql", "dbml", "rails"];

/** What happens to an existing table with the same name as an imported one (IM-03.1). */
export type ImportConflictChoice = "keep_both" | "override";

export type ImportSource = {
  /** Reads the input; throws a CoreRequestError (`parse_error`, `too_large`) it cannot read. */
  parse: (bytes: ArrayBuffer, format?: InputFormat, dialect?: Dialect) => Promise<ImportReading>;
  /** Forgets a reading that will not be applied. */
  discard: (importId: string) => Promise<void>;
  /** Applies a reading; part 4b implements it on the preview, part 5 on the real editor. */
  apply: (importId: string, onConflict: ImportConflictChoice) => Promise<void>;
};
