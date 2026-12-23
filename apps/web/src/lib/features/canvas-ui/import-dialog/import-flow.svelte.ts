// The import dialog's flow (IM-01 to IM-04): the source (pasted text or an uploaded file), the
// core's reading of it, a format or dialect override that reads it again, and the name clash
// choice. It reaches a core only through an `ImportSource`, so the design preview and the real
// editor share it. At most one reading is kept: a new one discards the previous, and closing
// discards the last.
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

import {
  formatsWithDialect,
  type ImportConflictChoice,
  type ImportReading,
  type ImportSource,
} from "./import-source.ts";

export type ImportSourceKind = "paste" | "upload";

/** Tables, groups and notes: what an import adds to the canvas. */
function objectCount(stats: ImportReading["stats"]): number {
  return stats.tables + stats.groups + stats.notes;
}

export class ImportFlow {
  sourceKind = $state<ImportSourceKind>("paste");
  pastedText = $state("");
  fileName = $state<string | null>(null);
  isReading = $state(false);
  reading = $state.raw<ImportReading | null>(null);
  /** A parse_error or too_large message from the core, shown instead of a reading. */
  problem = $state<string | null>(null);
  /** The format the input was last read as: the reading's, or the one chosen. */
  format = $state<InputFormat | null>(null);
  /** The dialect the input was last read as: the reading's, or the one chosen. */
  dialect = $state<Dialect | null>(null);
  conflictChoice = $state<ImportConflictChoice>("keep_both");
  canImport = $derived(
    this.reading !== null && !this.isReading && objectCount(this.reading.stats) > 0,
  );
  /** Whether a table, group or enum of the reading has a name the diagram already has. */
  hasConflicts = $derived(
    this.reading !== null &&
      [
        this.reading.conflicts,
        this.reading.conflicting_groups,
        this.reading.conflicting_enums,
      ].some((names) => names.length > 0),
  );
  /** Whether no group or enum of the reading clashes, so the choices are about tables. */
  hasOnlyTableConflicts = $derived(
    this.reading === null ||
      (this.reading.conflicting_groups.length === 0 && this.reading.conflicting_enums.length === 0),
  );

  #bytes: ArrayBuffer | null = null;
  /** Counts reads, so an answer to an older read that arrives late is discarded, not shown. */
  #readNumber = 0;

  constructor(readonly source: ImportSource) {}

  /** Reads the pasted text, detecting its format and dialect. */
  async readPastedText(): Promise<void> {
    if (this.pastedText.trim() === "") {
      return;
    }
    this.#bytes = new TextEncoder().encode(this.pastedText).buffer as ArrayBuffer;
    await this.#read();
  }

  /** Reads an uploaded file, detecting its format and dialect. */
  async readFile(file: File): Promise<void> {
    await this.readFileBytes(file.name, await file.arrayBuffer());
  }

  /** Reads a file's bytes as an upload: a file dropped on the editor (IM-01.2). */
  async readFileBytes(fileName: string, bytes: ArrayBuffer): Promise<void> {
    this.sourceKind = "upload";
    this.fileName = fileName;
    this.#bytes = bytes;
    await this.#read();
  }

  /** Reads the same input again as another format (IM-02.1). */
  async chooseFormat(format: InputFormat): Promise<void> {
    const keepsDialect = formatsWithDialect.includes(format);
    await this.#read(format, keepsDialect ? (this.dialect ?? undefined) : undefined);
  }

  /** Reads the same input again in another dialect, in the format it has (IM-02.1, IM-10.7). */
  async chooseDialect(dialect: Dialect): Promise<void> {
    await this.#read(this.format ?? "sql", dialect);
  }

  /** Applies the reading with the chosen name clash handling, then starts over. */
  async apply(): Promise<void> {
    if (!this.reading || !this.canImport) {
      return;
    }
    await this.source.apply(this.reading.import_id, this.conflictChoice);
    this.#reset();
  }

  /** Discards the reading, if any, and starts over: the dialog was closed. */
  async close(): Promise<void> {
    this.#readNumber += 1;
    const reading = this.reading;
    this.#reset();
    if (reading) {
      await this.source.discard(reading.import_id);
    }
  }

  async #read(format?: InputFormat, dialect?: Dialect): Promise<void> {
    if (!this.#bytes) {
      return;
    }
    this.#readNumber += 1;
    const readNumber = this.#readNumber;
    const previous = this.reading;
    this.reading = null;
    this.problem = null;
    this.format = format ?? null;
    this.dialect = dialect ?? null;
    this.isReading = true;
    try {
      if (previous) {
        await this.source.discard(previous.import_id);
      }
      const reading = await this.source.parse(this.#bytes.slice(0), format, dialect);
      if (readNumber !== this.#readNumber) {
        await this.source.discard(reading.import_id);
        return;
      }
      this.reading = reading;
      this.format = reading.format;
      this.dialect = reading.dialect;
      this.conflictChoice = "keep_both";
    } catch (error) {
      if (readNumber === this.#readNumber) {
        this.problem = error instanceof Error ? error.message : String(error);
      }
    } finally {
      if (readNumber === this.#readNumber) {
        this.isReading = false;
      }
    }
  }

  #reset() {
    this.sourceKind = "paste";
    this.pastedText = "";
    this.fileName = null;
    this.isReading = false;
    this.reading = null;
    this.problem = null;
    this.format = null;
    this.dialect = null;
    this.conflictChoice = "keep_both";
    this.#bytes = null;
  }
}
