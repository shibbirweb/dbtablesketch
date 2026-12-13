// Runs the parses `core.wasm` hands out in `import.wasm` (D1 of the rust-core-wasm plan): the
// core worker gives each parse request and its bytes to an ImportParserHost and hands every step
// back to `core.wasm` (wasm-core.ts). In the core worker the host is `importWorkerParserHost`,
// which sends each parse to the import worker (import-worker.ts) over a MessagePort; there
// `serveImportParses` runs it on `inWorkerImportParserHost`, one slice of about 20 ms per event
// loop turn, so `import.wasm` never runs in the worker that holds the document (D16).

/** One parse `core.wasm` asks for (`takeImportParseRequests`), as it gives it. */
export type ImportParseRequest = {
  job_id: string;
  request_id: number;
  format: string;
  dialect: string | null;
  diagram_dialect: string | null;
};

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

/** What the host uses of `import.wasm`'s glue (`WasmImportParser`, crates/dbtablesketch-wasm). */
export type WasmImportParser = {
  /** Reads for one slice and returns the step as JSON text (`working`, `finished` or `failed`). */
  advance(): string;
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
 * The host that runs `import.wasm` in the worker it is in (the import worker). `loadParser` loads
 * the module once, on the first parse, and a parse that arrives while it loads waits for that
 * load (CR-04.6); a module that fails to load fails that parse and is tried again next time. A
 * parse stopped while it waits never starts. A parse that throws (a trap) fails as `internal`.
 */
export function inWorkerImportParserHost(
  loadParser: () => Promise<WasmImportParserConstructor>,
  scheduleTurn: ScheduleTurn,
): ImportParserHost {
  let loading: Promise<WasmImportParserConstructor> | null = null;
  return {
    parse(parseRequest, bytes, onStep) {
      let isStopped = false;
      let parser: WasmImportParser | null = null;
      const end = (step: ImportParseStep) => {
        isStopped = true;
        parser?.free();
        parser = null;
        onStep(step);
      };
      const advanceOneSlice = () => {
        if (isStopped || !parser) {
          return;
        }
        let step: ImportParseStep;
        try {
          step = importParseStepFrom(parser.advance());
        } catch (error) {
          end({
            kind: "failed",
            failureJson: failureJson(
              "internal",
              `The import module stopped: ${error instanceof Error ? error.message : String(error)}`,
            ),
          });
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
          if (isStopped) {
            return;
          }
          try {
            parser = new Parser(JSON.stringify(parseRequest), bytes);
          } catch (error) {
            end({
              kind: "failed",
              failureJson: failureJson(
                "internal",
                `The import module could not start the parse: ${error instanceof Error ? error.message : String(error)}`,
              ),
            });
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
          parser?.free();
          parser = null;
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

/** What the import worker sends back: each step of a parse, the JSON text untouched. */
export type ImportWorkerStep = { kind: "step"; parseId: number; step: ImportParseStep };

/** The message the page sends the core worker to connect it to an import worker. */
export type ImportWorkerConnection = { importWorkerPort: MessagePort };

export function isImportWorkerConnection(message: unknown): message is ImportWorkerConnection {
  return (
    message !== null &&
    typeof message === "object" &&
    "importWorkerPort" in message &&
    typeof (message as { importWorkerPort?: { postMessage?: unknown } }).importWorkerPort
      ?.postMessage === "function"
  );
}

/** The buffer to move with the bytes, when they fill it; otherwise they are copied. */
function transferableBufferOf(bytes: Uint8Array): ArrayBuffer[] {
  const buffer = bytes.buffer;
  return buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === buffer.byteLength
    ? [buffer]
    : [];
}

export type ImportWorkerParserHost = ImportParserHost & {
  /**
   * Connects the host to an import worker's port. Parses started before the first port wait for
   * it; a later port replaces the one before (part 6 restarts the import worker this way).
   */
  connect(port: MessagePort): void;
};

/**
 * The host in the core worker: each parse goes to the import worker as a message, its bytes moved
 * (not copied), and each step comes back as the worker sent it. `stop` tells the import worker
 * to stop and drops any step still on its way.
 */
export function importWorkerParserHost(): ImportWorkerParserHost {
  let connectedPort: MessagePort | null = null;
  let nextParseId = 1;
  const stepListeners = new Map<number, (step: ImportParseStep) => void>();
  const waitingRequests: [ImportWorkerRequest, ArrayBuffer[]][] = [];

  const send = (request: ImportWorkerRequest, transfer: ArrayBuffer[] = []) => {
    if (connectedPort) {
      connectedPort.postMessage(request, transfer);
    } else {
      waitingRequests.push([request, transfer]);
    }
  };

  const hearStep = (event: MessageEvent<ImportWorkerStep>) => {
    const { parseId, step } = event.data;
    const onStep = stepListeners.get(parseId);
    if (!onStep) {
      return;
    }
    if (step.kind !== "working") {
      stepListeners.delete(parseId);
    }
    onStep(step);
  };

  return {
    connect(port) {
      if (connectedPort) {
        connectedPort.onmessage = null;
      }
      connectedPort = port;
      port.onmessage = hearStep;
      for (const [request, transfer] of waitingRequests.splice(0)) {
        port.postMessage(request, transfer);
      }
    },
    parse(parseRequest, bytes, onStep) {
      const parseId = nextParseId;
      nextParseId += 1;
      stepListeners.set(parseId, onStep);
      send({ kind: "parse", parseId, parseRequest, bytes }, transferableBufferOf(bytes));
      return {
        stop() {
          if (stepListeners.delete(parseId)) {
            send({ kind: "stop", parseId });
          }
        },
      };
    },
  };
}

/**
 * The import worker's side of the port: runs each parse the core worker sends on `host` and
 * sends back every step, until the parse ends or the core worker stops it.
 */
export function serveImportParses(port: MessagePort, host: ImportParserHost): void {
  const runningParses = new Map<number, RunningImportParse>();
  port.onmessage = (event: MessageEvent<ImportWorkerRequest>) => {
    const request = event.data;
    if (request.kind === "stop") {
      runningParses.get(request.parseId)?.stop();
      runningParses.delete(request.parseId);
      return;
    }
    const { parseId } = request;
    let hasEnded = false;
    const runningParse = host.parse(request.parseRequest, request.bytes, (step) => {
      if (step.kind !== "working") {
        hasEnded = true;
        runningParses.delete(parseId);
      }
      port.postMessage({ kind: "step", parseId, step } satisfies ImportWorkerStep);
    });
    if (!hasEnded) {
      runningParses.set(parseId, runningParse);
    }
  };
}
