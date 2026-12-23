// The import dialog's flow (IM-14, IM-01 to IM-04) in three steps: Source (pasted text or an
// uploaded file), Options (the format and dialect the core read it as, with overrides that read it
// again, and the name clash choice) and Review (what Import will bring). It reaches a core only
// through an `ImportSource`, so the design preview and the real editor share it. At most one
// reading is kept: a new one discards the previous, and closing discards the last.
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

import {
  formatsWithDialect,
  type ImportConflictChoice,
  type ImportReading,
  type ImportSource,
} from "./import-source.ts";

export type ImportSourceKind = "paste" | "upload";

export type ImportStep = "source" | "options" | "review";

/** The steps in the order the dialog leads through them. */
export const importSteps: readonly ImportStep[] = ["source", "options", "review"];

/** An uploaded or dropped file. Choosing a file again makes a new one, so it is read again. */
type ImportFile = { name: string; bytes: ArrayBuffer };

/** What Source holds: the pasted text or the file. The same value is the same input. */
type ImportInput = string | ImportFile;

/** How a read ended; "outdated" when a newer read or closing came before its answer. */
type ReadOutcome = "read" | "failed" | "outdated";

/** Tables, groups and notes: what an import adds to the canvas. */
function objectCount(stats: ImportReading["stats"]): number {
  return stats.tables + stats.groups + stats.notes;
}

/** The input's bytes as a copy of their own, since the core takes the ones it is given. */
function inputBytes(input: ImportInput): ArrayBuffer {
  return typeof input === "string"
    ? (new TextEncoder().encode(input).buffer as ArrayBuffer)
    : input.bytes.slice(0);
}

function problemMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class ImportFlow {
  step = $state<ImportStep>("source");
  sourceKind = $state<ImportSourceKind>("paste");
  pastedText = $state("");
  isReading = $state(false);
  reading = $state.raw<ImportReading | null>(null);
  /** A parse_error or too_large message from the core, shown instead of a reading. */
  problem = $state<string | null>(null);
  /** The format the input was last read as: the reading's, or the one chosen. */
  format = $state<InputFormat | null>(null);
  /** The dialect the input was last read as: the reading's, or the one chosen. */
  dialect = $state<Dialect | null>(null);
  conflictChoice = $state<ImportConflictChoice>("keep_both");
  /** Whether Source shows how to get a schema (IM-08.1); kept until the dialog closes. */
  isSchemaHelpOpen = $state(false);

  #file = $state.raw<ImportFile | null>(null);
  /** The input whose format was detected: Options is about it, and Next does not detect it again. */
  #detectedInput = $state.raw<ImportInput | null>(null);
  /** Counts reads, so an answer to an older read that arrives late is discarded, not shown. */
  #readNumber = 0;
  /** Counts chosen files, so an older one whose bytes arrive late is dropped. */
  #fileNumber = 0;

  fileName = $derived(this.#file?.name ?? null);
  /** What the chosen source holds, or null while it is empty. */
  #input = $derived.by((): ImportInput | null => {
    if (this.sourceKind === "upload") {
      return this.#file;
    }
    return this.pastedText.trim() === "" ? null : this.pastedText;
  });
  /** The problem of the step that is open: a failed override stays on Options. */
  stepProblem = $derived.by((): string | null => {
    const problemStep: ImportStep = this.#detectedInput === null ? "source" : "options";
    return this.step === problemStep ? this.problem : null;
  });
  canGoNext = $derived.by((): boolean => {
    if (this.isReading) {
      return false;
    }
    if (this.step === "source") {
      return this.#input !== null;
    }
    return this.step === "options" && this.reading !== null;
  });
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

  constructor(readonly source: ImportSource) {}

  /** Changes where the input comes from; what each source holds is kept. */
  chooseSource(sourceKind: ImportSourceKind): void {
    this.sourceKind = sourceKind;
    this.problem = null;
  }

  /** Takes an uploaded file; Next reads it. */
  async chooseFile(file: File): Promise<void> {
    this.#fileNumber += 1;
    const fileNumber = this.#fileNumber;
    this.chooseSource("upload");
    this.#file = null;
    try {
      const bytes = await file.arrayBuffer();
      if (fileNumber === this.#fileNumber) {
        this.#file = { name: file.name, bytes };
      }
    } catch (error) {
      if (fileNumber === this.#fileNumber) {
        this.#detectedInput = null;
        this.problem = problemMessage(error);
      }
    }
  }

  /**
   * Opens Options with a file's bytes read as an upload: a file dropped on the editor or handed
   * over (IM-14.6). One that cannot be read goes back to Source with the message.
   */
  async readFileBytes(fileName: string, bytes: ArrayBuffer): Promise<void> {
    this.#fileNumber += 1;
    const file = { name: fileName, bytes };
    this.sourceKind = "upload";
    this.#file = file;
    this.step = "options";
    if ((await this.#detect(file)) === "failed") {
      this.step = "source";
    }
  }

  /** Goes on: Next on Source reads the input, unless it is the one already read (IM-14.2). */
  async goNext(): Promise<void> {
    if (!this.canGoNext) {
      return;
    }
    if (this.step === "options") {
      this.step = "review";
      return;
    }
    const input = this.#input;
    if (input === null) {
      return;
    }
    if (input !== this.#detectedInput) {
      if ((await this.#detect(input)) === "read") {
        this.step = "options";
      }
      return;
    }
    this.step = "options";
    if (this.reading === null) {
      // The chosen format or dialect could not be read: it is tried again, and can be changed.
      await this.#read(input, this.format ?? undefined, this.dialect ?? undefined);
    }
  }

  /** Goes to the step before, with every choice kept (IM-14.5). */
  goBack(): void {
    const previousStep = importSteps[importSteps.indexOf(this.step) - 1];
    if (previousStep !== undefined) {
      this.step = previousStep;
    }
  }

  /** Reads the same input again as another format (IM-02.1). */
  async chooseFormat(format: InputFormat): Promise<void> {
    const keepsDialect = formatsWithDialect.includes(format);
    await this.#readAgain(format, keepsDialect ? (this.dialect ?? undefined) : undefined);
  }

  /** Reads the same input again in another dialect, in the format it has (IM-02.1, IM-10.7). */
  async chooseDialect(dialect: Dialect): Promise<void> {
    await this.#readAgain(this.format ?? "sql", dialect);
  }

  /**
   * Applies the reading with the chosen name clash handling, then starts over. The step stays
   * until the dialog closes, so Source does not open for a moment after an import.
   */
  async apply(): Promise<void> {
    if (!this.reading || !this.canImport) {
      return;
    }
    await this.source.apply(this.reading.import_id, this.conflictChoice);
    const { step } = this;
    this.#reset();
    this.step = step;
  }

  /** Discards the reading, also one on its way, and starts over: the dialog was closed. */
  async close(): Promise<void> {
    this.#readNumber += 1;
    this.#fileNumber += 1;
    const reading = this.reading;
    this.#reset();
    if (reading) {
      await this.source.discard(reading.import_id);
    }
  }

  /** Reads a new input, detecting its format and dialect; the clash choice starts over. */
  async #detect(input: ImportInput): Promise<ReadOutcome> {
    this.#detectedInput = null;
    this.conflictChoice = "keep_both";
    const outcome = await this.#read(input);
    if (outcome === "read") {
      this.#detectedInput = input;
    }
    return outcome;
  }

  async #readAgain(format: InputFormat, dialect?: Dialect): Promise<void> {
    if (this.#detectedInput !== null) {
      await this.#read(this.#detectedInput, format, dialect);
    }
  }

  async #read(input: ImportInput, format?: InputFormat, dialect?: Dialect): Promise<ReadOutcome> {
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
      const reading = await this.source.parse(inputBytes(input), format, dialect);
      if (readNumber !== this.#readNumber) {
        await this.source.discard(reading.import_id);
        return "outdated";
      }
      this.reading = reading;
      this.format = reading.format;
      this.dialect = reading.dialect;
      return "read";
    } catch (error) {
      if (readNumber !== this.#readNumber) {
        return "outdated";
      }
      this.problem = problemMessage(error);
      return "failed";
    } finally {
      if (readNumber === this.#readNumber) {
        this.isReading = false;
      }
    }
  }

  #reset() {
    this.step = "source";
    this.sourceKind = "paste";
    this.pastedText = "";
    this.#file = null;
    this.#detectedInput = null;
    this.isReading = false;
    this.reading = null;
    this.problem = null;
    this.format = null;
    this.dialect = null;
    this.conflictChoice = "keep_both";
    this.isSchemaHelpOpen = false;
  }
}
