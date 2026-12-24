// The import dialog's flow (IM-14, IM-01 to IM-04) in three steps: Source (pasted text, an
// uploaded file or one on GitHub, fetched on Next, IM-16), Options (the format and dialect the core read it as, with overrides that read it
// again, and the name clash choice) and Review (what Import will bring). It reaches a core only
// through an `ImportSource`, so the design preview and the real editor share it. At most one
// reading is kept: a new one discards the previous, and closing discards the last.
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

import {
  parseGithubAddress,
  type GithubFileLocation,
} from "#lib/features/import-export/github-address.ts";
import {
  fetchGithubFile,
  findGithubSchemaFiles,
  GithubFetchError,
  type FetchFunction,
} from "#lib/features/import-export/github-schema-files.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import {
  formatsWithDialect,
  type ImportConflictChoice,
  type ImportReading,
  type ImportSource,
  type ImportSourceKind,
} from "./import-source.ts";

export type ImportStep = "source" | "options" | "review";

/** The steps in the order the dialog leads through them. */
export const importSteps: readonly ImportStep[] = ["source", "options", "review"];

/** An uploaded or dropped file. Choosing a file again makes a new one, so it is read again. */
type ImportFile = { name: string; bytes: ArrayBuffer };

/** A file fetched from GitHub, and where it was found. */
type GithubImportFile = ImportFile & { location: GithubFileLocation };

/** What Source holds: the pasted text or the file. The same value is the same input. */
type ImportInput = string | ImportFile;

/** How a read ended; "outdated" when a newer read or closing came before its answer. */
type ReadOutcome = "read" | "failed" | "outdated";

/** Whether a reading has tables, groups or notes: what an import adds to the canvas. */
export function hasImportableObjects(stats: ImportReading["stats"]): boolean {
  return stats.tables + stats.groups + stats.notes > 0;
}

/** The input's bytes as a copy of their own, since the core takes the ones it is given. */
function inputBytes(input: ImportInput): ArrayBuffer {
  return typeof input === "string"
    ? (new TextEncoder().encode(input).buffer as ArrayBuffer)
    : input.bytes.slice(0);
}

/** What went wrong, in words for the person: GitHub's problems have their own (IM-16.5). */
export function problemMessage(error: unknown): string {
  if (error instanceof GithubFetchError) {
    return editorMessages.importDialog.github.problems[error.problem];
  }
  return error instanceof Error ? error.message : String(error);
}

export class ImportFlow {
  step = $state<ImportStep>("source");
  sourceKind = $state<ImportSourceKind>("paste");
  pastedText = $state("");
  /** The address as it is typed; `changeGithubAddress` changes it. */
  githubAddress = $state("");
  /** The schema files found in a repository that has several, to pick one of (IM-16.2). */
  githubFiles = $state.raw<readonly GithubFileLocation[]>([]);
  /** The path picked among `githubFiles`. */
  githubPath = $state<string | null>(null);
  /** Whether GitHub is being asked: the address and the source can change, which stops it. */
  isFetching = $state(false);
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
  #githubFile = $state.raw<GithubImportFile | null>(null);
  /** Stops the fetch on its way; a fetch whose controller is no longer this one is outdated. */
  #fetchController: AbortController | null = null;
  /** The input whose format was detected: Options is about it, and Next does not detect it again. */
  #detectedInput = $state.raw<ImportInput | null>(null);
  /** Counts reads, so an answer to an older read that arrives late is discarded, not shown. */
  #readNumber = 0;
  /** Counts chosen files, so an older one whose bytes arrive late is dropped. */
  #fileNumber = 0;

  fileName = $derived(this.#file?.name ?? null);
  /** Where the file fetched from GitHub is, while GitHub is the source (IM-16.4). */
  githubLocation = $derived(
    this.sourceKind === "github" ? (this.#githubFile?.location ?? null) : null,
  );
  /** What the chosen source holds, or null while it is empty or not fetched yet. */
  #input = $derived.by((): ImportInput | null => {
    if (this.sourceKind === "upload") {
      return this.#file;
    }
    if (this.sourceKind === "github") {
      return this.#githubFile;
    }
    return this.pastedText.trim() === "" ? null : this.pastedText;
  });
  /** The problem of the step that is open: a failed override stays on Options. */
  stepProblem = $derived.by((): string | null => {
    const problemStep: ImportStep = this.#detectedInput === null ? "source" : "options";
    return this.step === problemStep ? this.problem : null;
  });
  canGoNext = $derived.by((): boolean => {
    if (this.isReading || this.isFetching) {
      return false;
    }
    if (this.step === "source" && this.sourceKind === "github") {
      const isPickMissing = this.githubFiles.length > 0 && this.githubPath === null;
      return this.githubAddress.trim() !== "" && !isPickMissing;
    }
    if (this.step === "source") {
      return this.#input !== null;
    }
    return this.step === "options" && this.reading !== null;
  });
  canImport = $derived(
    this.reading !== null && !this.isReading && hasImportableObjects(this.reading.stats),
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

  constructor(
    readonly source: ImportSource,
    readonly fetchFile: FetchFunction = (url, options) => fetch(url, options),
  ) {}

  /** Changes where the input comes from; what each source holds is kept. */
  chooseSource(sourceKind: ImportSourceKind): void {
    this.#stopFetching();
    this.sourceKind = sourceKind;
    this.problem = null;
  }

  /** Takes another GitHub address; Next fetches it, and what the last one gave is dropped. */
  changeGithubAddress(address: string): void {
    this.#stopFetching();
    this.githubAddress = address;
    this.githubFiles = [];
    this.githubPath = null;
    this.#githubFile = null;
    this.problem = null;
  }

  /** Picks one of the schema files found in the repository; Next fetches it. */
  pickGithubFile(path: string): void {
    this.#stopFetching();
    this.githubPath = path;
    this.#githubFile = null;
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
    this.#stopFetching();
    const file = { name: fileName, bytes };
    this.sourceKind = "upload";
    this.#file = file;
    this.step = "options";
    if ((await this.#detect(file)) === "failed") {
      this.step = "source";
    }
  }

  /**
   * Opens Source on a GitHub address and asks for it at once, as Next does: a link to a repository
   * with several schema files, to pick one of them (PG-04.2, IM-16.2).
   */
  async openGithubAddress(address: string): Promise<void> {
    this.chooseSource("github");
    this.changeGithubAddress(address);
    await this.goNext();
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
    if (this.sourceKind === "github" && this.#githubFile === null) {
      const hasFetched = await this.#fetchFromGithub();
      if (!hasFetched) {
        return;
      }
    }
    const input = this.#input;
    if (input === null) {
      return;
    }
    if (input !== this.#detectedInput) {
      const outcome = await this.#detect(input);
      if (outcome === "read") {
        this.step = "options";
      }
      if (outcome === "failed" && input === this.#githubFile) {
        // Next asks GitHub again, where the file may be mended by then.
        this.#githubFile = null;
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
    this.#stopFetching();
    const reading = this.reading;
    this.#reset();
    if (reading) {
      await this.source.discard(reading.import_id);
    }
  }

  /**
   * Fetches what the address names (IM-16.2, IM-16.3): its file, the only schema file of the
   * repository or the picked one. A repository with several lists them and fetches none yet.
   * Answers whether it has the file: not when it failed, was stopped or is still to be picked.
   */
  async #fetchFromGithub(): Promise<boolean> {
    const address = parseGithubAddress(this.githubAddress);
    if (address === null) {
      this.#detectedInput = null;
      this.problem = editorMessages.importDialog.github.unknownAddress;
      return false;
    }
    const controller = new AbortController();
    const options = { fetchFile: this.fetchFile, signal: controller.signal };
    this.#fetchController = controller;
    this.#detectedInput = null;
    this.problem = null;
    this.isFetching = true;
    try {
      let location = this.githubFiles.find((file) => file.path === this.githubPath);
      if (address.kind === "file") {
        location = address.file;
      } else if (location === undefined) {
        const files = await findGithubSchemaFiles(address, options);
        if (controller !== this.#fetchController) {
          return false;
        }
        if (files.length > 1) {
          this.githubFiles = files;
          return false;
        }
        location = files[0]!;
      }
      const bytes = await fetchGithubFile(location, options);
      if (controller !== this.#fetchController) {
        return false;
      }
      const name = location.path.split("/").at(-1) ?? location.path;
      this.#githubFile = { name, bytes, location };
      return true;
    } catch (error) {
      if (controller === this.#fetchController) {
        this.problem = problemMessage(error);
      }
      return false;
    } finally {
      if (controller === this.#fetchController) {
        this.#stopFetching();
      }
    }
  }

  #stopFetching(): void {
    this.#fetchController?.abort();
    this.#fetchController = null;
    this.isFetching = false;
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
    this.changeGithubAddress("");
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
