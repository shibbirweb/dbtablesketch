// Runs the parses `core.wasm` hands out in `import.wasm` (D1 of the rust-core-wasm plan): the
// core worker gives each parse request and its bytes to an ImportParserHost and hands every step
// back to `core.wasm` (wasm-core.ts). The host here runs `import.wasm` in the core worker itself,
// one slice of about 20 ms per event loop turn; the import worker that replaces it (part 5)
// implements the same interface.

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
 * The host that runs `import.wasm` in the core worker. `loadParser` loads the module once, on
 * the first parse; a module that fails to load fails that parse and is tried again next time.
 * A parse that throws (a trap) fails as `internal`.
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
