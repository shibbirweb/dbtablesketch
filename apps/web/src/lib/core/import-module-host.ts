// Runs the parses `core.wasm` hands out in `import.wasm` and the exports in `export.wasm` (D1 of
// the rust-core-wasm plan, D11): the core worker gives each parse request and its bytes to an
// ImportModuleHost and hands every step back to `core.wasm` (wasm-core.ts). In the core worker the host is `importWorkerHost`,
// which sends each parse to the import worker (import-worker.ts) over a MessagePort; there
// `serveImportModuleWork` runs it on `inWorkerImportModuleHost`, one slice of about 20 ms per event
// loop turn, so `import.wasm` never runs in the worker that holds the document (D16).
//
// A statement that crashes `import.wasm` (a stack overflow, CR-04.7) ends that import worker:
// it tells the page which parse and statement crashed, the page starts a fresh import worker
// (import-worker-restarts.ts) and tells the core worker, whose host sends the parse again with
// that statement in `failed_statements`, so it is reported as a statement that could not be read
// and the rest imports. A parse that stops reporting slices is stopped by the page the same way,
// and the host fails it (CR-04.8).
//
// A DBML text is read in `dbml.wasm`, which the import worker loads beside `import.wasm` the first
// time (importModuleFor); everything here holds for both modules.
//
// An export (SQL, Markdown for AI, Laravel migrations, Laravel Blueprint) is written by `export.wasm`
// in the same worker. It goes the same way, with the open document's bytes, and is written in one
// turn of its own, so it goes between the slices of a parse that is running. `core.wasm` writes our
// own file and DBML itself.
//
// SQL to format (`sql.format`, TL-01) goes to `import.wasm` the same way as an export goes to
// `export.wasm`: one call in a turn of its own, one answer.
//
// The DBML text of code mode (`dbml.get`, `dbml.edit`) is read in `dbml.wasm`, also in one turn, and
// laid out there the same way (`dbml.format`). The
// import worker keeps one reader, which keeps its last reading, so an edit sends no schema.
// `core.wasm` keeps the text and the schema, so a replaced worker loses neither: its new reader
// asks for the schema.

import type { ImportModuleName } from "./import-module-loading";

/** One parse `core.wasm` asks for (`takeImportParseRequests`), as it gives it. */
export type ImportParseRequest = {
  job_id: string;
  request_id: number;
  format: string;
  dialect: string | null;
  diagram_dialect: string | null;
  /** Statements an earlier attempt crashed on, added by the host when it sends a parse again. */
  failed_statements?: FailedStatement[];
};

/** A statement that crashed `import.wasm`, by its index among the input's statements. */
export type FailedStatement = { index: number; reason: string };

/**
 * One step of a parse. The parsed import and the failure stay JSON text, as `import.wasm`
 * writes them and `core.wasm` reads them, so a large import is never parsed in between.
 */
export type ImportParseStep =
  | { kind: "working"; done: number; total: number }
  | { kind: "finished"; parsedJson: string }
  | { kind: "failed"; failureJson: string };

/** One export `core.wasm` asks for (`takeExportRequest`), as it gives it. */
export type ImportModuleExportRequest = {
  job_id: string;
  request_id: number;
  format: string;
  scope: unknown;
  options: Record<string, unknown>;
  /** The time of the export, in milliseconds since the Unix epoch. */
  exported_at: number;
};

/** What an export ended with: the written file, or the failure as JSON text for `core.wasm`. */
export type ExportAnswer =
  | { kind: "written"; filename: string; mime: string; bytes: Uint8Array<ArrayBuffer> }
  | { kind: "failed"; failureJson: string };

/** SQL `core.wasm` asks to have formatted (`takeSqlFormatRequest`), as it gives it. */
export type ImportModuleSqlFormatRequest = {
  job_id: string;
  request_id: number;
  text: string;
  dialect: string;
  options: Record<string, unknown>;
};

/** What a formatting ended with: the SQL, or the failure as JSON text for `core.wasm`. */
export type SqlFormatAnswer =
  { kind: "formatted"; text: string } | { kind: "failed"; failureJson: string };

/** A DBML text `core.wasm` asks to have read (`takeCodeReading`), as it gives it. */
export type ImportModuleCodeReading = {
  readingId: number;
  requestJson: string;
  text: string;
  /** The document's schema as JSON text, when the reader needs it. */
  schemaJson: string | undefined;
};

/** What a reading ended with, as JSON text for `core.wasm`. */
export type CodeReadingAnswer =
  { kind: "read"; answerJson: string } | { kind: "failed"; failureJson: string };

/** A running parse, export, formatting or reading. */
export type RunningModuleWork = {
  /** Stops the work; no step or answer is reported after it. */
  stop(): void;
};

export type ImportModuleHost = {
  /**
   * Starts one parse of `bytes`. `onStep` hears every step, up to and including the one
   * `finished` or `failed` step that ends it, and nothing after `stop`.
   */
  parse(
    parseRequest: ImportParseRequest,
    bytes: Uint8Array,
    onStep: (step: ImportParseStep) => void,
  ): RunningModuleWork;
  /**
   * Writes one export of the diagram in `documentBytes` (its file's JSON). `onAnswer` hears the
   * one answer, and nothing after `stop`.
   */
  writeExport(
    exportRequest: ImportModuleExportRequest,
    documentBytes: Uint8Array,
    onAnswer: (answer: ExportAnswer) => void,
  ): RunningModuleWork;
  /** Formats SQL. `onAnswer` hears the one answer, and nothing after `stop`. */
  formatSql(
    sqlFormatRequest: ImportModuleSqlFormatRequest,
    onAnswer: (answer: SqlFormatAnswer) => void,
  ): RunningModuleWork;
  /** Reads the DBML text of code mode. `onAnswer` hears the one answer, and nothing after `stop`. */
  readCode(
    codeReading: ImportModuleCodeReading,
    onAnswer: (answer: CodeReadingAnswer) => void,
  ): RunningModuleWork;
};

/** Hears which statement a parse reads (`StatementWatch` in `import.wasm`'s glue). */
export type StatementWatch = {
  statementStarts(index: number): void;
  statementEnds(): void;
};

/** What the host uses of an import's parser (`WasmImportParser`, crates/dbtablesketch-wasm). */
export type WasmImportParser = {
  /** Reads for one slice and returns the step as JSON text (`working`, `finished` or `failed`). */
  advance(): string;
  watchStatements(watch: StatementWatch): void;
  free(): void;
};

export type WasmImportParserConstructor = new (
  parseRequestJson: string,
  bytes: Uint8Array,
) => WasmImportParser;

/** What `WasmExportWriter.write` returns: the written file, or `failureJson` and nothing else. */
export type WasmExportAnswer = {
  readonly filename: string;
  readonly mime: string;
  readonly bytes: Uint8Array;
  readonly failureJson: string | undefined;
  free(): void;
};

/** What the host uses of the glue of a module that parses. */
export type ParserModuleClasses = {
  WasmImportParser: WasmImportParserConstructor;
};

/** What the host uses of code mode's reader (`WasmCodeReader`). */
export type WasmCodeReader = {
  /** Reads the text and returns the answer as JSON text, `{ "failed": ... }` when it cannot. */
  read(requestJson: string, text: string, schemaJson?: string): string;
  /** Frees what the last text was read with, which takes a while for a large one. */
  tidy(): void;
};

/** What the host uses of `dbml.wasm`'s glue: a parser, and the reader it has alone. */
export type DbmlModuleClasses = ParserModuleClasses & { WasmCodeReader: new () => WasmCodeReader };

/** What `WasmSqlFormatter.format` returns: the SQL, or `failureJson` with an empty text. */
export type WasmSqlFormatAnswer = {
  readonly text: string;
  readonly failureJson: string | undefined;
  free(): void;
};

/** What the host uses of `import.wasm`'s glue: a parser, and the SQL formatter it has alone. */
export type ImportModuleClasses = ParserModuleClasses & {
  WasmSqlFormatter: { format(requestJson: string): WasmSqlFormatAnswer };
};

/** What the host uses of `export.wasm`'s glue. */
export type ExportModuleClasses = {
  WasmExportWriter: { write(requestJson: string, documentBytes: Uint8Array): WasmExportAnswer };
};

/** The modules that parse. */
export type ParserModuleName = Exclude<ImportModuleName, "export">;

/** Loads a module and instantiates it. Only `export.wasm` writes exports. */
export type LoadImportModule = {
  (moduleName: "import"): Promise<ImportModuleClasses>;
  (moduleName: "dbml"): Promise<DbmlModuleClasses>;
  (moduleName: ParserModuleName): Promise<ParserModuleClasses>;
  (moduleName: "export"): Promise<ExportModuleClasses>;
};

/** The module that has the parser of a format. */
export function importModuleFor(format: string): ParserModuleName {
  return format === "dbml" ? "dbml" : "import";
}

/** Runs a function on a later event loop turn, so messages that arrived meanwhile go first. */
export type ScheduleTurn = (run: () => void) => void;

/**
 * A ScheduleTurn on a MessageChannel: unlike `setTimeout(0)`, it is not slowed to 4 ms once
 * turns nest, and a message posted to the worker still runs between two turns.
 */
export function messageChannelTurns(): ScheduleTurn {
  const channel = new MessageChannel();
  const waitingRuns: (() => void)[] = [];
  channel.port1.onmessage = () => waitingRuns.shift()?.();
  return (run) => {
    waitingRuns.push(run);
    channel.port2.postMessage(null);
  };
}

const finishedPrefix = '{"finished":';
const failedPrefix = '{"failed":';

/**
 * What a DBML text is refused with when `dbml.wasm` did not load. It is fetched only for the first
 * DBML text, so a person without a connection meets this one; the browser's own words for a
 * failed fetch would not help them.
 */
export const dbmlLoadFailureMessage =
  "The part of the app that reads DBML could not be loaded. Check your connection, then read the text again.";

/**
 * What an export is refused with when `export.wasm` did not load: before it was fetched at idle, or
 * under Save-Data, a person without a connection meets this one.
 */
export const exportLoadFailureMessage =
  "The part of the app that writes exports could not be loaded. Check your connection, then download again.";

/** What a formatting is refused with when `import.wasm` did not load. */
export const sqlFormatLoadFailureMessage =
  "The part of the app that formats SQL could not be loaded. Check your connection, then try again.";

/** A failure as `core.wasm` reads it (`CoreFailure`), as JSON text. */
export function failureJson(code: string, message: string): string {
  return JSON.stringify({ code, message });
}

/**
 * The step in `WasmImportParser.advance()`'s text. `import.wasm` writes it as compact JSON with
 * one key (`serde_json`), so the parsed import is cut out of the text instead of read and
 * written again; anything else is read as JSON.
 */
export function importParseStepFrom(advanceText: string): ImportParseStep {
  if (advanceText.startsWith(finishedPrefix) && advanceText.endsWith("}")) {
    return { kind: "finished", parsedJson: advanceText.slice(finishedPrefix.length, -1) };
  }
  if (advanceText.startsWith(failedPrefix) && advanceText.endsWith("}")) {
    return { kind: "failed", failureJson: advanceText.slice(failedPrefix.length, -1) };
  }
  let step: unknown;
  try {
    step = JSON.parse(advanceText);
  } catch {
    step = null;
  }
  const working = (step as { working?: { done?: unknown; total?: unknown } } | null)?.working;
  if (typeof working?.done === "number" && typeof working.total === "number") {
    return { kind: "working", done: working.done, total: working.total };
  }
  return {
    kind: "failed",
    failureJson: failureJson("internal", `The import module sent a step it cannot read`),
  };
}

/**
 * A module crashed while a parse or export ran (CR-04.7): the instance cannot be used again.
 * `statementIndex` is the statement it was reading, or null when it crashed outside any
 * statement or in an export; `reason` says why, for people.
 */
export type ImportModuleCrash = {
  kind: "crashed";
  statementIndex: number | null;
  reason: string;
};

/** A step of a parse in the import worker: an ImportParseStep, or the crash that ended it. */
export type InWorkerParseStep = ImportParseStep | ImportModuleCrash;

export type InWorkerImportModuleHost = {
  /** As ImportModuleHost's `parse`; a crash ends the parse with a `crashed` step. */
  parse(
    parseRequest: ImportParseRequest,
    bytes: Uint8Array,
    onStep: (step: InWorkerParseStep) => void,
  ): RunningModuleWork;
  /** As ImportModuleHost's `writeExport`; a crash ends the export with a `crashed` answer. */
  writeExport(
    exportRequest: ImportModuleExportRequest,
    documentBytes: Uint8Array,
    onAnswer: (answer: ExportAnswer | ImportModuleCrash) => void,
  ): RunningModuleWork;
  /** As ImportModuleHost's `formatSql`; a crash ends the formatting with a `crashed` answer. */
  formatSql(
    sqlFormatRequest: ImportModuleSqlFormatRequest,
    onAnswer: (answer: SqlFormatAnswer | ImportModuleCrash) => void,
  ): RunningModuleWork;
  /** As ImportModuleHost's `readCode`; a crash ends the reading with a `crashed` answer. */
  readCode(
    codeReading: ImportModuleCodeReading,
    onAnswer: (answer: CodeReadingAnswer | ImportModuleCrash) => void,
  ): RunningModuleWork;
};

/** What the import worker was doing when a slice started. */
export type ImportModuleWorkKind = "parse" | "export" | "sql-format" | "code-reading";

/** Why a statement stopped `import.wasm`, as its warning shows it. */
export function crashReasonOf(error: unknown): string {
  if (error instanceof RangeError) {
    return "it is nested too deeply to read here";
  }
  return `the reader stopped: ${problemOf(error)}`;
}

/** Why an export stopped `export.wasm`, as its failure shows it. */
export function exportCrashReasonOf(error: unknown): string {
  if (error instanceof RangeError) {
    return "the diagram needs more memory than there is";
  }
  return `the writer stopped: ${problemOf(error)}`;
}

/** Why SQL stopped the formatter, as its failure shows it. */
export function sqlFormatCrashReasonOf(error: unknown): string {
  if (error instanceof RangeError) {
    return "it needs more memory than there is";
  }
  return `the formatter stopped: ${problemOf(error)}`;
}

/** Why a DBML text stopped code mode's reader, as its failure shows it. */
export function codeReadingCrashReasonOf(error: unknown): string {
  if (error instanceof RangeError) {
    return "it is nested too deeply or needs more memory than there is";
  }
  return `the reader stopped: ${problemOf(error)}`;
}

function problemOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Reads what the module returned for an export and frees it. */
function exportAnswerFrom(answer: WasmExportAnswer): ExportAnswer {
  try {
    if (answer.failureJson !== undefined) {
      return { kind: "failed", failureJson: answer.failureJson };
    }
    // The glue's bytes are its own copy; `slice` would copy them once more.
    const bytes = answer.bytes as Uint8Array<ArrayBuffer>;
    return { kind: "written", filename: answer.filename, mime: answer.mime, bytes };
  } finally {
    answer.free();
  }
}

/** Reads what the module returned for SQL and frees it. */
function sqlFormatAnswerFrom(answer: WasmSqlFormatAnswer): SqlFormatAnswer {
  try {
    const { failureJson: answeredFailureJson } = answer;
    return answeredFailureJson === undefined
      ? { kind: "formatted", text: answer.text }
      : { kind: "failed", failureJson: answeredFailureJson };
  } finally {
    answer.free();
  }
}

/**
 * The host that runs `import.wasm`, `dbml.wasm` and `export.wasm` in the worker it is in (the import
 * worker). `loadModule` loads each module once, on the first parse or export that needs it, and
 * work that needs it while it loads waits for that load (CR-04.6), and no other work does; a module that fails to load fails it and is tried again next time. Work
 * stopped while it waits never starts. Parses and exports start in the order they come.
 * `onSliceStarts` hears each slice of a parse, and each export, before it runs, so the page can
 * tell work that stopped answering (CR-04.8).
 *
 * A parse that throws (a stack overflow or a trap) ends with a `crashed` step naming the
 * statement it was reading, and an export that throws with a `crashed` answer. The instance is
 * then broken, so the host runs nothing more: all other work stops without a word, and the page
 * replaces the whole worker (CR-04.7).
 */
export function inWorkerImportModuleHost(
  loadModule: LoadImportModule,
  scheduleTurn: ScheduleTurn,
  onSliceStarts: (workKind: ImportModuleWorkKind) => void = () => {},
): InWorkerImportModuleHost {
  let hasCrashed = false;
  let codeReader: WasmCodeReader | null = null;

  /** Keeps one module's load for all the work that needs it, until the load fails. */
  const loadOnce = <Classes>(load: () => Promise<Classes>) => {
    let loading: Promise<Classes> | null = null;
    return () => {
      loading ??= load().catch((error: unknown) => {
        loading = null;
        throw error;
      });
      return loading;
    };
  };
  const loadImport = loadOnce(() => loadModule("import"));
  const loadDbml = loadOnce(() => loadModule("dbml"));
  const loadExport = loadOnce(() => loadModule("export"));

  /** Hands over the module once it is loaded, or the failure `failureMessage` words. */
  const whenLoaded = <Classes>(
    failureMessage: (problem: string) => string,
    loading: Promise<Classes>,
    onLoaded: (module: Classes) => void,
    onLoadFailure: (failureJson: string) => void,
  ) => {
    loading.then(onLoaded, (error: unknown) => {
      onLoadFailure(failureJson("internal", failureMessage(problemOf(error))));
    });
  };

  return {
    parse(parseRequest, bytes, onStep) {
      let isStopped = false;
      let parser: WasmImportParser | null = null;
      let statementInProgress: number | null = null;
      const freeParser = () => {
        // A crashed instance is never called again, not even to free.
        if (!hasCrashed) {
          parser?.free();
        }
        parser = null;
      };
      const end = (step: InWorkerParseStep) => {
        isStopped = true;
        freeParser();
        onStep(step);
      };
      const crash = (error: unknown) => {
        hasCrashed = true;
        end({ kind: "crashed", statementIndex: statementInProgress, reason: crashReasonOf(error) });
      };
      const advanceOneSlice = () => {
        if (isStopped || hasCrashed || !parser) {
          return;
        }
        onSliceStarts("parse");
        let step: ImportParseStep;
        try {
          step = importParseStepFrom(parser.advance());
        } catch (error) {
          crash(error);
          return;
        }
        if (step.kind !== "working") {
          end(step);
          return;
        }
        onStep(step);
        scheduleTurn(advanceOneSlice);
      };
      const moduleName = importModuleFor(parseRequest.format);
      whenLoaded<ParserModuleClasses>(
        (problem) =>
          moduleName === "dbml"
            ? dbmlLoadFailureMessage
            : `The import module could not load: ${problem}`,
        moduleName === "dbml" ? loadDbml() : loadImport(),
        ({ WasmImportParser: Parser }) => {
          if (isStopped || hasCrashed) {
            return;
          }
          try {
            parser = new Parser(JSON.stringify(parseRequest), bytes);
            parser.watchStatements({
              statementStarts(index) {
                statementInProgress = index;
              },
              statementEnds() {
                statementInProgress = null;
              },
            });
          } catch (error) {
            crash(error);
            return;
          }
          scheduleTurn(advanceOneSlice);
        },
        (loadFailureJson) => {
          if (!isStopped) {
            end({ kind: "failed", failureJson: loadFailureJson });
          }
        },
      );
      return {
        stop() {
          isStopped = true;
          freeParser();
        },
      };
    },
    writeExport(exportRequest, documentBytes, onAnswer) {
      let isStopped = false;
      const writeInOneTurn = ({ WasmExportWriter }: ExportModuleClasses) => {
        if (isStopped || hasCrashed) {
          return;
        }
        onSliceStarts("export");
        let answer: ExportAnswer | ImportModuleCrash;
        try {
          answer = exportAnswerFrom(
            WasmExportWriter.write(JSON.stringify(exportRequest), documentBytes),
          );
        } catch (error) {
          hasCrashed = true;
          answer = { kind: "crashed", statementIndex: null, reason: exportCrashReasonOf(error) };
        }
        onAnswer(answer);
      };
      whenLoaded(
        () => exportLoadFailureMessage,
        loadExport(),
        (module) => scheduleTurn(() => writeInOneTurn(module)),
        (loadFailureJson) => {
          if (!isStopped) {
            onAnswer({ kind: "failed", failureJson: loadFailureJson });
          }
        },
      );
      return {
        stop() {
          isStopped = true;
        },
      };
    },
    formatSql(sqlFormatRequest, onAnswer) {
      let isStopped = false;
      const formatInOneTurn = ({ WasmSqlFormatter }: ImportModuleClasses) => {
        if (isStopped || hasCrashed) {
          return;
        }
        onSliceStarts("sql-format");
        let answer: SqlFormatAnswer | ImportModuleCrash;
        try {
          answer = sqlFormatAnswerFrom(WasmSqlFormatter.format(JSON.stringify(sqlFormatRequest)));
        } catch (error) {
          hasCrashed = true;
          answer = { kind: "crashed", statementIndex: null, reason: sqlFormatCrashReasonOf(error) };
        }
        onAnswer(answer);
      };
      whenLoaded(
        () => sqlFormatLoadFailureMessage,
        loadImport(),
        (module) => scheduleTurn(() => formatInOneTurn(module)),
        (loadFailureJson) => {
          if (!isStopped) {
            onAnswer({ kind: "failed", failureJson: loadFailureJson });
          }
        },
      );
      return {
        stop() {
          isStopped = true;
        },
      };
    },
    readCode({ requestJson, text, schemaJson }, onAnswer) {
      let isStopped = false;
      const readInOneTurn = ({ WasmCodeReader: Reader }: DbmlModuleClasses) => {
        if (isStopped || hasCrashed) {
          return;
        }
        onSliceStarts("code-reading");
        let answer: CodeReadingAnswer | ImportModuleCrash;
        try {
          codeReader ??= new Reader();
          answer = codeReadingAnswerFrom(codeReader.read(requestJson, text, schemaJson));
        } catch (error) {
          hasCrashed = true;
          answer = {
            kind: "crashed",
            statementIndex: null,
            reason: codeReadingCrashReasonOf(error),
          };
        }
        onAnswer(answer);
        if (answer.kind !== "crashed") {
          codeReader?.tidy();
        }
      };
      whenLoaded(
        () => dbmlLoadFailureMessage,
        loadDbml(),
        (module) => scheduleTurn(() => readInOneTurn(module)),
        (loadFailureJson) => {
          if (!isStopped) {
            onAnswer({ kind: "failed", failureJson: loadFailureJson });
          }
        },
      );
      return {
        stop() {
          isStopped = true;
        },
      };
    },
  };
}

/** The answer in `WasmCodeReader.read()`'s text, which stays JSON text for `core.wasm`. */
function codeReadingAnswerFrom(answerJson: string): CodeReadingAnswer {
  return answerJson.startsWith(failedPrefix)
    ? { kind: "failed", failureJson: answerJson.slice(failedPrefix.length, -1) }
    : { kind: "read", answerJson };
}

/** What the core worker sends the import worker over their MessagePort. */
export type ImportWorkerRequest =
  | {
      kind: "parse";
      workId: number;
      parseRequest: ImportParseRequest;
      bytes: Uint8Array;
    }
  | {
      kind: "export";
      workId: number;
      exportRequest: ImportModuleExportRequest;
      documentBytes: Uint8Array;
    }
  | { kind: "sql-format"; workId: number; sqlFormatRequest: ImportModuleSqlFormatRequest }
  | { kind: "code-reading"; workId: number; codeReading: ImportModuleCodeReading }
  | { kind: "stop"; workId: number };

/**
 * What the import worker sends back for a parse: each step, the JSON text untouched, with the
 * linear memory of the worker's modules after it (CR-04.11).
 */
export type ImportWorkerStep = {
  kind: "step";
  workId: number;
  step: ImportParseStep;
  memoryBytes: number;
};

/** What the import worker sends back for an export: its one answer, with the same memory. */
export type ImportWorkerExportAnswer = {
  kind: "export-answer";
  workId: number;
  answer: ExportAnswer;
  memoryBytes: number;
};

/** What the import worker sends back for SQL to format: its one answer, with the same memory. */
export type ImportWorkerSqlFormatAnswer = {
  kind: "sql-format-answer";
  workId: number;
  answer: SqlFormatAnswer;
  memoryBytes: number;
};

/** What the import worker sends back for a text of code mode: its one answer, with the same memory. */
export type ImportWorkerCodeReadingAnswer = {
  kind: "code-reading-answer";
  workId: number;
  answer: CodeReadingAnswer;
  memoryBytes: number;
};

/**
 * What the import worker tells the page (import-worker-restarts.ts): a slice of a parse or an
 * export starts, nothing runs any more, or a module crashed on the parse or export `workId`.
 */
export type ImportWorkerReport =
  | { kind: "slice-starts"; workKind: ImportModuleWorkKind }
  | { kind: "idle" }
  | { kind: "crashed"; workId: number; statementIndex: number | null; reason: string };

export function isImportWorkerReport(message: unknown): message is ImportWorkerReport {
  const kind = (message as { kind?: unknown } | null)?.kind;
  return kind === "slice-starts" || kind === "idle" || kind === "crashed";
}

/**
 * Why the page replaced the import worker: a module crashed, or a parse or an export (the
 * `workKind` that ran last) took too long.
 */
export type ImportWorkerStop =
  | { kind: "crashed"; workId: number; statementIndex: number | null; reason: string }
  | { kind: "timed-out"; workKind: ImportModuleWorkKind };

/**
 * The message the page sends the core worker to connect it to an import worker. After a restart
 * it says why the import worker before it stopped.
 */
export type ImportWorkerConnection = {
  importWorkerPort: MessagePort;
  previousWorkerStop?: ImportWorkerStop;
};

export function isImportWorkerConnection(message: unknown): message is ImportWorkerConnection {
  return (
    message !== null &&
    typeof message === "object" &&
    "importWorkerPort" in message &&
    typeof (message as { importWorkerPort?: { postMessage?: unknown } }).importWorkerPort
      ?.postMessage === "function"
  );
}

/**
 * How many statements of one parse may crash `import.wasm` before the parse fails: each one
 * costs a fresh import worker and a parse from the start.
 */
export const MAXIMUM_FAILED_STATEMENTS = 10;

/** The failure of a parse the page stopped for running past the time limit (CR-04.8). */
export const timedOutFailureJson = failureJson(
  "internal",
  "The import took too long and was stopped. Try a smaller file, or split it into parts.",
);

/** The failure of an export the page stopped for running past the time limit. */
export const exportTimedOutFailureJson = failureJson(
  "internal",
  "The export took too long and was stopped. Try exporting fewer tables at a time.",
);

/** The failure of a formatting the page stopped for running past the time limit. */
export const sqlFormatTimedOutFailureJson = failureJson(
  "internal",
  "Formatting took too long and was stopped. Try a shorter text.",
);

/** The failure of a reading the page stopped for running past the time limit. */
export const codeReadingTimedOutFailureJson = failureJson(
  "internal",
  "Reading the code took too long and was stopped. Your code is kept; the diagram stays as it was.",
);

export type ImportWorkerHost = ImportModuleHost & {
  /**
   * Connects the host to an import worker's port. Parses and exports started before the first port wait for
   * it. A later port replaces the one before, after the page restarted the import worker for
   * `previousWorkerStop`: the work that worker held is sent again, or fails (see
   * `importWorkerHost`).
   */
  connect(port: MessagePort, previousWorkerStop?: ImportWorkerStop): void;
  /**
   * The import worker's WebAssembly memory as it last reported it with a step (CR-04.11); 0
   * before its first step and after it was replaced.
   */
  importMemoryBytes(): number;
};

/** A parse the host has sent and not yet heard end. */
type SentParse = {
  parseRequest: ImportParseRequest;
  bytes: Uint8Array;
  onStep: (step: ImportParseStep) => void;
};

/** An export the host has sent and not yet heard the answer of. */
type SentExport = {
  exportRequest: ImportModuleExportRequest;
  documentBytes: Uint8Array;
  onAnswer: (answer: ExportAnswer) => void;
};

/** SQL the host has sent to be formatted and not yet heard the answer of. */
type SentSqlFormat = {
  sqlFormatRequest: ImportModuleSqlFormatRequest;
  onAnswer: (answer: SqlFormatAnswer) => void;
};

/** A text the host has sent to be read and not yet heard the answer of. */
type SentCodeReading = {
  codeReading: ImportModuleCodeReading;
  onAnswer: (answer: CodeReadingAnswer) => void;
};

/**
 * What becomes of a parse the stopped import worker held: sent again (with the crashed statement
 * added to its `failed_statements`), or failed.
 */
export function parseAfterWorkerStop(
  workId: number,
  parseRequest: ImportParseRequest,
  workerStop: ImportWorkerStop,
): { resend: ImportParseRequest } | { failureJson: string } {
  if (workerStop.kind === "timed-out") {
    // An export that ran too long never ends a parse: that one starts again on the new worker.
    return workerStop.workKind === "parse"
      ? { failureJson: timedOutFailureJson }
      : { resend: parseRequest };
  }
  if (workerStop.workId !== workId) {
    // Another parse crashed the worker; this one starts again on the new one.
    return { resend: parseRequest };
  }
  const failedStatements = parseRequest.failed_statements ?? [];
  const { statementIndex, reason } = workerStop;
  if (statementIndex === null) {
    return {
      failureJson: failureJson(
        "internal",
        `The import stopped while reading this file (${reason}).`,
      ),
    };
  }
  if (
    failedStatements.length >= MAXIMUM_FAILED_STATEMENTS ||
    failedStatements.some((failedStatement) => failedStatement.index === statementIndex)
  ) {
    return {
      failureJson: failureJson(
        "internal",
        `The import stopped: more than ${MAXIMUM_FAILED_STATEMENTS} statements could not be read (${reason}).`,
      ),
    };
  }
  return {
    resend: {
      ...parseRequest,
      failed_statements: [...failedStatements, { index: statementIndex, reason }],
    },
  };
}

/**
 * The failure of an export the stopped import worker held, or null when other work stopped the
 * worker and the export is sent again.
 */
export function exportFailureAfterWorkerStop(
  workId: number,
  workerStop: ImportWorkerStop,
): string | null {
  if (workerStop.kind === "timed-out") {
    return workerStop.workKind === "export" ? exportTimedOutFailureJson : null;
  }
  return workerStop.workId === workId
    ? failureJson(
        "internal",
        `The export stopped while writing this diagram (${workerStop.reason}).`,
      )
    : null;
}

/**
 * The failure of a formatting the stopped import worker held, or null when other work stopped the
 * worker and the SQL is sent again.
 */
export function sqlFormatFailureAfterWorkerStop(
  workId: number,
  workerStop: ImportWorkerStop,
): string | null {
  if (workerStop.kind === "timed-out") {
    return workerStop.workKind === "sql-format" ? sqlFormatTimedOutFailureJson : null;
  }
  return workerStop.workId === workId
    ? failureJson("internal", `This SQL could not be formatted (${workerStop.reason}).`)
    : null;
}

/**
 * The failure of a reading of code mode the stopped import worker held, or null when other work
 * stopped the worker and the text is sent again.
 */
export function codeReadingFailureAfterWorkerStop(
  workId: number,
  workerStop: ImportWorkerStop,
): string | null {
  if (workerStop.kind === "timed-out") {
    return workerStop.workKind === "code-reading" ? codeReadingTimedOutFailureJson : null;
  }
  return workerStop.workId === workId
    ? failureJson(
        "internal",
        `This code could not be read (${workerStop.reason}). It is kept; the diagram stays as it was.`,
      )
    : null;
}

/**
 * The host in the core worker: each parse goes to the import worker as a message and each step
 * comes back as the worker sent it. `stop` tells the import worker to stop and drops any step
 * still on its way. The host keeps each parse's request and bytes until it ends, so it can send
 * the parse again to a restarted import worker (the bytes are copied to the import worker, not
 * moved, for that reason). An export goes the same way, with one answer in place of the steps.
 */
export function importWorkerHost(): ImportWorkerHost {
  let connectedPort: MessagePort | null = null;
  let nextWorkId = 1;
  let lastImportMemoryBytes = 0;
  const sentParses = new Map<number, SentParse>();
  const sentExports = new Map<number, SentExport>();
  const sentSqlFormats = new Map<number, SentSqlFormat>();
  const sentCodeReadings = new Map<number, SentCodeReading>();
  const waitingRequests: ImportWorkerRequest[] = [];

  const send = (request: ImportWorkerRequest) => {
    if (connectedPort) {
      connectedPort.postMessage(request);
    } else {
      waitingRequests.push(request);
    }
  };

  const hearWorker = (
    event: MessageEvent<
      | ImportWorkerStep
      | ImportWorkerExportAnswer
      | ImportWorkerSqlFormatAnswer
      | ImportWorkerCodeReadingAnswer
    >,
  ) => {
    const { workId, memoryBytes } = event.data;
    if (typeof memoryBytes === "number") {
      lastImportMemoryBytes = memoryBytes;
    }
    if (event.data.kind === "export-answer") {
      const sentExport = sentExports.get(workId);
      sentExports.delete(workId);
      sentExport?.onAnswer(event.data.answer);
      return;
    }
    if (event.data.kind === "sql-format-answer") {
      const sentSqlFormat = sentSqlFormats.get(workId);
      sentSqlFormats.delete(workId);
      sentSqlFormat?.onAnswer(event.data.answer);
      return;
    }
    if (event.data.kind === "code-reading-answer") {
      const sentCodeReading = sentCodeReadings.get(workId);
      sentCodeReadings.delete(workId);
      sentCodeReading?.onAnswer(event.data.answer);
      return;
    }
    const { step } = event.data;
    const sentParse = sentParses.get(workId);
    if (!sentParse) {
      return;
    }
    if (step.kind !== "working") {
      sentParses.delete(workId);
    }
    sentParse.onStep(step);
  };

  /** Sends again, or fails, every parse, export and formatting the stopped import worker held. */
  const recoverWork = (workerStop: ImportWorkerStop) => {
    for (const [workId, sentParse] of [...sentParses]) {
      const outcome = parseAfterWorkerStop(workId, sentParse.parseRequest, workerStop);
      if ("resend" in outcome) {
        sentParse.parseRequest = outcome.resend;
        send({ kind: "parse", workId, parseRequest: outcome.resend, bytes: sentParse.bytes });
      } else {
        sentParses.delete(workId);
        sentParse.onStep({ kind: "failed", failureJson: outcome.failureJson });
      }
    }
    for (const [workId, { exportRequest, documentBytes, onAnswer }] of [...sentExports]) {
      const exportFailureJson = exportFailureAfterWorkerStop(workId, workerStop);
      if (exportFailureJson === null) {
        send({ kind: "export", workId, exportRequest, documentBytes });
      } else {
        sentExports.delete(workId);
        onAnswer({ kind: "failed", failureJson: exportFailureJson });
      }
    }
    for (const [workId, { sqlFormatRequest, onAnswer }] of [...sentSqlFormats]) {
      const sqlFormatFailureJson = sqlFormatFailureAfterWorkerStop(workId, workerStop);
      if (sqlFormatFailureJson === null) {
        send({ kind: "sql-format", workId, sqlFormatRequest });
      } else {
        sentSqlFormats.delete(workId);
        onAnswer({ kind: "failed", failureJson: sqlFormatFailureJson });
      }
    }
    for (const [workId, { codeReading, onAnswer }] of [...sentCodeReadings]) {
      const codeReadingFailureJson = codeReadingFailureAfterWorkerStop(workId, workerStop);
      if (codeReadingFailureJson === null) {
        send({ kind: "code-reading", workId, codeReading });
      } else {
        sentCodeReadings.delete(workId);
        onAnswer({ kind: "failed", failureJson: codeReadingFailureJson });
      }
    }
  };

  return {
    connect(port, previousWorkerStop) {
      if (connectedPort) {
        // Steps still on their way from the stopped worker are dropped with its port.
        connectedPort.onmessage = null;
        // The new worker's module is a fresh instance.
        lastImportMemoryBytes = 0;
      }
      connectedPort = port;
      port.onmessage = hearWorker;
      for (const request of waitingRequests.splice(0)) {
        port.postMessage(request);
      }
      if (previousWorkerStop) {
        recoverWork(previousWorkerStop);
      }
    },
    importMemoryBytes() {
      return lastImportMemoryBytes;
    },
    parse(parseRequest, bytes, onStep) {
      const workId = nextWorkId;
      nextWorkId += 1;
      sentParses.set(workId, { parseRequest, bytes, onStep });
      send({ kind: "parse", workId, parseRequest, bytes });
      return {
        stop() {
          if (sentParses.delete(workId)) {
            send({ kind: "stop", workId });
          }
        },
      };
    },
    writeExport(exportRequest, documentBytes, onAnswer) {
      const workId = nextWorkId;
      nextWorkId += 1;
      sentExports.set(workId, { exportRequest, documentBytes, onAnswer });
      send({ kind: "export", workId, exportRequest, documentBytes });
      return {
        stop() {
          if (sentExports.delete(workId)) {
            send({ kind: "stop", workId });
          }
        },
      };
    },
    formatSql(sqlFormatRequest, onAnswer) {
      const workId = nextWorkId;
      nextWorkId += 1;
      sentSqlFormats.set(workId, { sqlFormatRequest, onAnswer });
      send({ kind: "sql-format", workId, sqlFormatRequest });
      return {
        stop() {
          if (sentSqlFormats.delete(workId)) {
            send({ kind: "stop", workId });
          }
        },
      };
    },
    readCode(codeReading, onAnswer) {
      const workId = nextWorkId;
      nextWorkId += 1;
      sentCodeReadings.set(workId, { codeReading, onAnswer });
      send({ kind: "code-reading", workId, codeReading });
      return {
        stop() {
          if (sentCodeReadings.delete(workId)) {
            send({ kind: "stop", workId });
          }
        },
      };
    },
  };
}

/**
 * The import worker's side of the port: runs each parse and export the core worker sends on
 * `host` and sends back every step or the answer, until the work ends or the core worker stops
 * it. `report` tells the page when nothing runs any more and when a module crashed (that
 * work's steps end there: the page restarts the worker and the core worker sends it again or
 * fails it). Each step carries
 * `readMemoryBytes()`, the memory of the worker's modules then.
 */
export function serveImportModuleWork(
  port: MessagePort,
  host: InWorkerImportModuleHost,
  report: (report: ImportWorkerReport) => void = () => {},
  readMemoryBytes: () => number = () => 0,
): void {
  const runningWork = new Map<number, RunningModuleWork>();
  const forget = (workId: number) => {
    if (runningWork.delete(workId) && runningWork.size === 0) {
      report({ kind: "idle" });
    }
  };
  port.onmessage = (event: MessageEvent<ImportWorkerRequest>) => {
    const request = event.data;
    if (request.kind === "stop") {
      runningWork.get(request.workId)?.stop();
      forget(request.workId);
      return;
    }
    const { workId } = request;
    let hasEnded = false;
    // Counted as running before it starts, so work that ends at once still reports idle.
    runningWork.set(workId, { stop() {} });
    if (request.kind === "export") {
      const runningExport = host.writeExport(
        request.exportRequest,
        request.documentBytes,
        (answer) => {
          hasEnded = true;
          if (answer.kind === "crashed") {
            const { statementIndex, reason } = answer;
            report({ kind: "crashed", workId, statementIndex, reason });
            return;
          }
          port.postMessage(
            {
              kind: "export-answer",
              workId,
              answer,
              memoryBytes: readMemoryBytes(),
            } satisfies ImportWorkerExportAnswer,
            answer.kind === "written" ? [answer.bytes.buffer] : [],
          );
          forget(workId);
        },
      );
      if (!hasEnded) {
        runningWork.set(workId, runningExport);
      }
      return;
    }
    if (request.kind === "sql-format") {
      const runningSqlFormat = host.formatSql(request.sqlFormatRequest, (answer) => {
        hasEnded = true;
        if (answer.kind === "crashed") {
          const { statementIndex, reason } = answer;
          report({ kind: "crashed", workId, statementIndex, reason });
          return;
        }
        port.postMessage({
          kind: "sql-format-answer",
          workId,
          answer,
          memoryBytes: readMemoryBytes(),
        } satisfies ImportWorkerSqlFormatAnswer);
        forget(workId);
      });
      if (!hasEnded) {
        runningWork.set(workId, runningSqlFormat);
      }
      return;
    }
    if (request.kind === "code-reading") {
      const runningReading = host.readCode(request.codeReading, (answer) => {
        hasEnded = true;
        if (answer.kind === "crashed") {
          const { statementIndex, reason } = answer;
          report({ kind: "crashed", workId, statementIndex, reason });
          return;
        }
        port.postMessage({
          kind: "code-reading-answer",
          workId,
          answer,
          memoryBytes: readMemoryBytes(),
        } satisfies ImportWorkerCodeReadingAnswer);
        forget(workId);
      });
      if (!hasEnded) {
        runningWork.set(workId, runningReading);
      }
      return;
    }
    const runningParse = host.parse(request.parseRequest, request.bytes, (step) => {
      if (step.kind === "crashed") {
        hasEnded = true;
        report({
          kind: "crashed",
          workId,
          statementIndex: step.statementIndex,
          reason: step.reason,
        });
        return;
      }
      if (step.kind !== "working") {
        hasEnded = true;
        port.postMessage({
          kind: "step",
          workId,
          step,
          memoryBytes: readMemoryBytes(),
        } satisfies ImportWorkerStep);
        forget(workId);
        return;
      }
      port.postMessage({
        kind: "step",
        workId,
        step,
        memoryBytes: readMemoryBytes(),
      } satisfies ImportWorkerStep);
    });
    if (!hasEnded) {
      runningWork.set(workId, runningParse);
    }
  };
}
