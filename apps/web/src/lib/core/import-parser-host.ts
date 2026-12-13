// Runs the parses `core.wasm` hands out in `import.wasm` (D1 of the rust-core-wasm plan): the
// core worker gives each parse request and its bytes to an ImportParserHost and hands every step
// back to `core.wasm` (wasm-core.ts). In the core worker the host is `importWorkerParserHost`,
// which sends each parse to the import worker (import-worker.ts) over a MessagePort; there
// `serveImportParses` runs it on `inWorkerImportParserHost`, one slice of about 20 ms per event
// loop turn, so `import.wasm` never runs in the worker that holds the document (D16).
//
// A statement that crashes `import.wasm` (a stack overflow, CR-04.7) ends that import worker:
// it tells the page which parse and statement crashed, the page starts a fresh import worker
// (import-worker-restarts.ts) and tells the core worker, whose host sends the parse again with
// that statement in `failed_statements`, so it is reported as a statement that could not be read
// and the rest imports. A parse that stops reporting slices is stopped by the page the same way,
// and the host fails it (CR-04.8).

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

/** A running parse. */
export type RunningImportParse = {
  /** Stops the parse; no step is reported after it. */
  stop(): void;
};

export type ImportParserHost = {
  /**
   * Starts one parse of `bytes`. `onStep` hears every step, up to and including the one
   * `finished` or `failed` step that ends it, and nothing after `stop`.
   */
  parse(
    parseRequest: ImportParseRequest,
    bytes: Uint8Array,
    onStep: (step: ImportParseStep) => void,
  ): RunningImportParse;
};

/** Hears which statement a parse reads (`StatementWatch` in `import.wasm`'s glue). */
export type StatementWatch = {
  statementStarts(index: number): void;
  statementEnds(): void;
};

/** What the host uses of `import.wasm`'s glue (`WasmImportParser`, crates/dbtablesketch-wasm). */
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
 * `import.wasm` crashed while a parse ran (CR-04.7): the instance cannot be used again.
 * `statementIndex` is the statement it was reading, or null when it crashed outside any
 * statement; `reason` says why, for people.
 */
export type ImportModuleCrash = {
  kind: "crashed";
  statementIndex: number | null;
  reason: string;
};

/** A step of a parse in the import worker: an ImportParseStep, or the crash that ended it. */
export type InWorkerParseStep = ImportParseStep | ImportModuleCrash;

export type InWorkerImportParserHost = {
  /** As ImportParserHost's `parse`; a crash ends the parse with a `crashed` step. */
  parse(
    parseRequest: ImportParseRequest,
    bytes: Uint8Array,
    onStep: (step: InWorkerParseStep) => void,
  ): RunningImportParse;
};

/** Why a statement stopped `import.wasm`, as its warning shows it. */
export function crashReasonOf(error: unknown): string {
  if (error instanceof RangeError) {
    return "it is nested too deeply to read here";
  }
  return `the reader stopped: ${error instanceof Error ? error.message : String(error)}`;
}

/**
 * The host that runs `import.wasm` in the worker it is in (the import worker). `loadParser` loads
 * the module once, on the first parse, and a parse that arrives while it loads waits for that
 * load (CR-04.6); a module that fails to load fails that parse and is tried again next time. A
 * parse stopped while it waits never starts. `onSliceStarts` hears each slice before it runs,
 * so the page can tell a parse that stopped answering (CR-04.8).
 *
 * A parse that throws (a stack overflow or a trap) ends with a `crashed` step naming the
 * statement it was reading. The instance is then broken, so the host runs nothing more: every
 * other parse stops without a step, and the page replaces the whole worker (CR-04.7).
 */
export function inWorkerImportParserHost(
  loadParser: () => Promise<WasmImportParserConstructor>,
  scheduleTurn: ScheduleTurn,
  onSliceStarts: () => void = () => {},
): InWorkerImportParserHost {
  let loading: Promise<WasmImportParserConstructor> | null = null;
  let hasCrashed = false;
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
        onSliceStarts();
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
      loading ??= loadParser();
      loading.then(
        (Parser) => {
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
        (error: unknown) => {
          loading = null;
          if (isStopped) {
            return;
          }
          end({
            kind: "failed",
            failureJson: failureJson(
              "internal",
              `The import module could not load: ${error instanceof Error ? error.message : String(error)}`,
            ),
          });
        },
      );
      return {
        stop() {
          isStopped = true;
          freeParser();
        },
      };
    },
  };
}

/** What the core worker sends the import worker over their MessagePort. */
export type ImportWorkerRequest =
  | {
      kind: "parse";
      parseId: number;
      parseRequest: ImportParseRequest;
      bytes: Uint8Array;
    }
  | { kind: "stop"; parseId: number };

/**
 * What the import worker sends back: each step of a parse, the JSON text untouched, with the
 * import module's linear memory after it (CR-04.11).
 */
export type ImportWorkerStep = {
  kind: "step";
  parseId: number;
  step: ImportParseStep;
  memoryBytes: number;
};

/**
 * What the import worker tells the page (import-worker-restarts.ts): a slice starts, no parse
 * runs any more, or `import.wasm` crashed on the parse `parseId`.
 */
export type ImportWorkerReport =
  | { kind: "parsing" }
  | { kind: "idle" }
  | { kind: "crashed"; parseId: number; statementIndex: number | null; reason: string };

export function isImportWorkerReport(message: unknown): message is ImportWorkerReport {
  const kind = (message as { kind?: unknown } | null)?.kind;
  return kind === "parsing" || kind === "idle" || kind === "crashed";
}

/** Why the page replaced the import worker: `import.wasm` crashed, or a parse ran too long. */
export type ImportWorkerStop =
  | { kind: "crashed"; parseId: number; statementIndex: number | null; reason: string }
  | { kind: "timed-out" };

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

export type ImportWorkerParserHost = ImportParserHost & {
  /**
   * Connects the host to an import worker's port. Parses started before the first port wait for
   * it. A later port replaces the one before, after the page restarted the import worker for
   * `previousWorkerStop`: the parses that worker held are sent again, or fail (see
   * `importWorkerParserHost`).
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

/**
 * What becomes of a parse the stopped import worker held: sent again (with the crashed statement
 * added to its `failed_statements`), or failed.
 */
export function parseAfterWorkerStop(
  parseId: number,
  parseRequest: ImportParseRequest,
  workerStop: ImportWorkerStop,
): { resend: ImportParseRequest } | { failureJson: string } {
  if (workerStop.kind === "timed-out") {
    return { failureJson: timedOutFailureJson };
  }
  if (workerStop.parseId !== parseId) {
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
 * The host in the core worker: each parse goes to the import worker as a message and each step
 * comes back as the worker sent it. `stop` tells the import worker to stop and drops any step
 * still on its way. The host keeps each parse's request and bytes until it ends, so it can send
 * the parse again to a restarted import worker (the bytes are copied to the import worker, not
 * moved, for that reason).
 */
export function importWorkerParserHost(): ImportWorkerParserHost {
  let connectedPort: MessagePort | null = null;
  let nextParseId = 1;
  let lastImportMemoryBytes = 0;
  const sentParses = new Map<number, SentParse>();
  const waitingRequests: ImportWorkerRequest[] = [];

  const send = (request: ImportWorkerRequest) => {
    if (connectedPort) {
      connectedPort.postMessage(request);
    } else {
      waitingRequests.push(request);
    }
  };

  const hearStep = (event: MessageEvent<ImportWorkerStep>) => {
    const { parseId, step, memoryBytes } = event.data;
    if (typeof memoryBytes === "number") {
      lastImportMemoryBytes = memoryBytes;
    }
    const sentParse = sentParses.get(parseId);
    if (!sentParse) {
      return;
    }
    if (step.kind !== "working") {
      sentParses.delete(parseId);
    }
    sentParse.onStep(step);
  };

  /** Sends again, or fails, every parse the stopped import worker held. */
  const recoverParses = (workerStop: ImportWorkerStop) => {
    for (const [parseId, sentParse] of [...sentParses]) {
      const outcome = parseAfterWorkerStop(parseId, sentParse.parseRequest, workerStop);
      if ("resend" in outcome) {
        sentParse.parseRequest = outcome.resend;
        send({ kind: "parse", parseId, parseRequest: outcome.resend, bytes: sentParse.bytes });
      } else {
        sentParses.delete(parseId);
        sentParse.onStep({ kind: "failed", failureJson: outcome.failureJson });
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
      port.onmessage = hearStep;
      for (const request of waitingRequests.splice(0)) {
        port.postMessage(request);
      }
      if (previousWorkerStop) {
        recoverParses(previousWorkerStop);
      }
    },
    importMemoryBytes() {
      return lastImportMemoryBytes;
    },
    parse(parseRequest, bytes, onStep) {
      const parseId = nextParseId;
      nextParseId += 1;
      sentParses.set(parseId, { parseRequest, bytes, onStep });
      send({ kind: "parse", parseId, parseRequest, bytes });
      return {
        stop() {
          if (sentParses.delete(parseId)) {
            send({ kind: "stop", parseId });
          }
        },
      };
    },
  };
}

/**
 * The import worker's side of the port: runs each parse the core worker sends on `host` and
 * sends back every step, until the parse ends or the core worker stops it. `report` tells the
 * page when no parse runs any more and when `import.wasm` crashed (that parse's steps end there:
 * the page restarts the worker and the core worker sends it again). Each step carries
 * `readMemoryBytes()`, the import module's memory then.
 */
export function serveImportParses(
  port: MessagePort,
  host: InWorkerImportParserHost,
  report: (report: ImportWorkerReport) => void = () => {},
  readMemoryBytes: () => number = () => 0,
): void {
  const runningParses = new Map<number, RunningImportParse>();
  const forget = (parseId: number) => {
    if (runningParses.delete(parseId) && runningParses.size === 0) {
      report({ kind: "idle" });
    }
  };
  port.onmessage = (event: MessageEvent<ImportWorkerRequest>) => {
    const request = event.data;
    if (request.kind === "stop") {
      runningParses.get(request.parseId)?.stop();
      forget(request.parseId);
      return;
    }
    const { parseId } = request;
    let hasEnded = false;
    // Counted as running before it starts, so a parse that ends at once still reports idle.
    runningParses.set(parseId, { stop() {} });
    const runningParse = host.parse(request.parseRequest, request.bytes, (step) => {
      if (step.kind === "crashed") {
        hasEnded = true;
        report({
          kind: "crashed",
          parseId,
          statementIndex: step.statementIndex,
          reason: step.reason,
        });
        return;
      }
      if (step.kind !== "working") {
        hasEnded = true;
        port.postMessage({
          kind: "step",
          parseId,
          step,
          memoryBytes: readMemoryBytes(),
        } satisfies ImportWorkerStep);
        forget(parseId);
        return;
      }
      port.postMessage({
        kind: "step",
        parseId,
        step,
        memoryBytes: readMemoryBytes(),
      } satisfies ImportWorkerStep);
    });
    if (!hasEnded) {
      runningParses.set(parseId, runningParse);
    }
  };
}
