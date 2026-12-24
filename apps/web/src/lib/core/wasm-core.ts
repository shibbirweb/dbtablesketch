// The Rust core from `core.wasm` as a CoreHandler (CR-04, D1 of the rust-core-wasm plan), the
// same shape as the TypeScript core, so the core worker only chooses which one it runs
// (wasm-core-worker.ts). Messages cross into the module as JSON text with their ArrayBuffers
// beside it (crates/dbtablesketch-wasm/README.md): every buffer becomes `{ "$bytes": <index> }`,
// the buffers go one after another in one byte array, and their lengths in another. A running
// job (an import) advances one slice per event loop turn, so a `cancel` sent meanwhile reaches
// the core between slices. Parses run in `import.wasm` and the
// exports it does not write in `export.wasm`; `import.wasm` formats SQL too, and `dbml.wasm` reads
// the DBML text of code mode, all through an ImportModuleHost.
import {
  PROTOCOL_VERSION,
  type CoreMessage,
  type RequestMessage,
} from "@dbtablesketch/core-protocol";
import type { CoreHandler } from "@dbtablesketch/core-protocol/conformance";

import {
  failureJson,
  type CodeReadingAnswer,
  type ExportAnswer,
  type ImportModuleExportRequest,
  type ImportParseRequest,
  type ImportParseStep,
  type ImportModuleHost,
  type ImportModuleSqlFormatRequest,
  type RunningModuleWork,
  type ScheduleTurn,
  type SqlFormatAnswer,
} from "./import-module-host";

/** The messages one call caused, as `core.wasm` returns them (`OutgoingMessages`). */
export type WasmOutgoingMessages = {
  readonly messagesJson: string;
  readonly bytes: Uint8Array;
  readonly byteLengths: Uint32Array;
  free(): void;
};

/** An export to run in `export.wasm`, as `core.wasm` returns it (`OutsideExport`). */
export type WasmOutsideExport = {
  readonly requestJson: string;
  /** The open document as its file's JSON. */
  readonly documentBytes: Uint8Array;
  free(): void;
};

/** A DBML text to read in `dbml.wasm`, as `core.wasm` returns it (`OutsideCode`). */
export type WasmOutsideCode = {
  readonly readingId: number;
  readonly requestJson: string;
  readonly text: string;
  readonly schemaJson: string | undefined;
  free(): void;
};

/** What the adapter uses of `core.wasm`'s `WasmCore` (crates/dbtablesketch-wasm/src/lib.rs). */
export type WasmCoreInstance = {
  handleMessage(
    messageJson: string,
    bytes: Uint8Array,
    byteLengths: Uint32Array,
  ): WasmOutgoingMessages;
  hasPendingWork(): boolean;
  runPendingWork(): WasmOutgoingMessages;
  takeImportParseRequests(): string;
  deliverImportProgress(jobId: string, done: number, total: number): boolean;
  deliverImportResult(jobId: string, parsedJson: string): boolean;
  deliverImportFailure(jobId: string, failureJson: string): boolean;
  takeExportRequest(): WasmOutsideExport | undefined;
  deliverExportResult(jobId: string, filename: string, mime: string, bytes: Uint8Array): boolean;
  deliverExportFailure(jobId: string, failureJson: string): boolean;
  takeSqlFormatRequest(): string | undefined;
  deliverSqlFormatResult(jobId: string, text: string): boolean;
  deliverSqlFormatFailure(jobId: string, failureJson: string): boolean;
  takeCodeReading(): WasmOutsideCode | undefined;
  deliverCodeReading(readingId: number, answerJson: string): boolean;
  deliverCodeReadingFailure(readingId: number, failureJson: string): boolean;
  isWaitingForCode(): boolean;
  stopWaitingForCode(): WasmOutgoingMessages;
};

/**
 * How long a save waits for the DBML text to follow the diagram. After that it is saved as it is,
 * so a `dbml.wasm` that does not load never keeps anybody from saving.
 */
export const SAVE_WAIT_MILLISECONDS = 3_000;

/** A message with its ArrayBuffers taken out, as `handleMessage` takes it. */
export type IncomingBytes = { messageJson: string; bytes: Uint8Array; byteLengths: Uint32Array };

const bytesMarker = "$bytes";

/**
 * Replaces every ArrayBuffer in a message with `{ "$bytes": <index> }` and puts the buffers one
 * after another. A single buffer is read in place, not copied.
 */
export function takeIncomingBytes(message: unknown): IncomingBytes {
  const buffers: ArrayBuffer[] = [];
  const messageJson = JSON.stringify(message, (_key, value: unknown) => {
    if (value instanceof ArrayBuffer) {
      buffers.push(value);
      return { [bytesMarker]: buffers.length - 1 };
    }
    return value;
  });
  const byteLengths = Uint32Array.from(buffers.map((buffer) => buffer.byteLength));
  if (buffers.length === 1) {
    return { messageJson, bytes: new Uint8Array(buffers[0] as ArrayBuffer), byteLengths };
  }
  const bytes = new Uint8Array(byteLengths.reduce((total, byteLength) => total + byteLength, 0));
  let offset = 0;
  for (const buffer of buffers) {
    bytes.set(new Uint8Array(buffer), offset);
    offset += buffer.byteLength;
  }
  return { messageJson, bytes, byteLengths };
}

/** The buffer index in a `{ "$bytes": <index> }` object, or null when the value is not one. */
function bufferIndexOf(value: unknown): number | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const keys = Object.keys(value);
  const index = (value as Record<string, unknown>)[bytesMarker];
  return keys.length === 1 && typeof index === "number" ? index : null;
}

/** The messages one call returned, with each `{ "$bytes": <index> }` back as its own ArrayBuffer. */
export function restoreOutgoingMessages(
  messagesJson: string,
  bytes: Uint8Array,
  byteLengths: Uint32Array,
): CoreMessage[] {
  const buffers: ArrayBuffer[] = [];
  let offset = 0;
  for (const byteLength of byteLengths) {
    buffers.push(bytes.slice(offset, offset + byteLength).buffer);
    offset += byteLength;
  }
  return JSON.parse(messagesJson, (_key, value: unknown) => {
    const index = bufferIndexOf(value);
    return index !== null && index < buffers.length ? buffers[index] : value;
  }) as CoreMessage[];
}

/** Reads one call's messages and frees what the module returned. */
function readOutgoing(outgoing: WasmOutgoingMessages): CoreMessage[] {
  try {
    return restoreOutgoingMessages(outgoing.messagesJson, outgoing.bytes, outgoing.byteLengths);
  } finally {
    outgoing.free();
  }
}

export type WasmCoreOptions = {
  core: WasmCoreInstance;
  importModuleHost: ImportModuleHost;
  scheduleTurn: ScheduleTurn;
  /**
   * The WebAssembly memory the core uses now, in bytes: `core.wasm`'s linear memory and the
   * import worker's (CR-04.11). `stats` answers with it as `wasm_memory_bytes`, since the core
   * itself cannot read its memory (it is pure, CR-03.11). Left out, `stats` keeps the core's 0.
   */
  memoryBytes?: () => number;
};

/** A `stats` answer with `wasm_memory_bytes` set; any other message as it is. */
export function withWasmMemory(
  message: CoreMessage,
  statsRequestId: number,
  memoryBytes: number,
): CoreMessage {
  if (
    "event" in message ||
    message.id !== statsRequestId ||
    !message.ok ||
    message.result === null ||
    typeof message.result !== "object"
  ) {
    return message;
  }
  return { ...message, result: { ...message.result, wasm_memory_bytes: memoryBytes } };
}

/** The Rust core from `core.wasm` as a CoreHandler. */
export function createWasmCore({
  core,
  importModuleHost,
  scheduleTurn,
  memoryBytes,
}: WasmCoreOptions): CoreHandler {
  let post: (message: CoreMessage) => void = () => {};
  let isTurnScheduled = false;
  /** The parses, exports and formatting running in the import worker, by the request id they answer. */
  const runningWork = new Map<number, RunningModuleWork>();

  const postAll = (messages: CoreMessage[]) => {
    for (const message of messages) {
      // A request that has answered (finished, failed or cancelled) needs its parse or export no more.
      if (!("event" in message)) {
        runningWork.get(message.id)?.stop();
        runningWork.delete(message.id);
      }
      post(message);
    }
  };

  const runOneTurn = () => {
    isTurnScheduled = false;
    if (!core.hasPendingWork()) {
      return;
    }
    postAll(readOutgoing(core.runPendingWork()));
    startCodeReadings();
    limitWaitForCode();
    scheduleWork();
  };

  let waitTimer: ReturnType<typeof setTimeout> | null = null;

  /** Ends a wait for the DBML text that takes too long. */
  const limitWaitForCode = () => {
    if (!core.isWaitingForCode()) {
      if (waitTimer !== null) {
        clearTimeout(waitTimer);
        waitTimer = null;
      }
      return;
    }
    waitTimer ??= setTimeout(() => {
      waitTimer = null;
      postAll(readOutgoing(core.stopWaitingForCode()));
      scheduleWork();
    }, SAVE_WAIT_MILLISECONDS);
  };

  const scheduleWork = () => {
    if (!isTurnScheduled && core.hasPendingWork()) {
      isTurnScheduled = true;
      scheduleTurn(runOneTurn);
    }
  };

  const deliver = (parseRequest: ImportParseRequest, step: ImportParseStep) => {
    const jobId = parseRequest.job_id;
    if (step.kind === "working") {
      core.deliverImportProgress(jobId, step.done, step.total);
    } else {
      runningWork.delete(parseRequest.request_id);
      if (step.kind === "finished") {
        core.deliverImportResult(jobId, step.parsedJson);
      } else {
        core.deliverImportFailure(jobId, step.failureJson);
      }
    }
    scheduleWork();
  };

  /** Starts the parses the last request asked for, each over that request's bytes. */
  const startParses = (requestId: number, bytes: Uint8Array) => {
    const parseRequests = JSON.parse(core.takeImportParseRequests()) as ImportParseRequest[];
    for (const parseRequest of parseRequests) {
      if (parseRequest.request_id !== requestId) {
        // Every parse is taken right after the request that starts it, so this never happens.
        core.deliverImportFailure(
          parseRequest.job_id,
          failureJson("internal", "The worker no longer holds this request's bytes"),
        );
        continue;
      }
      runningWork.set(
        requestId,
        importModuleHost.parse(parseRequest, bytes, (step) => deliver(parseRequest, step)),
      );
    }
  };

  const deliverExport = (exportRequest: ImportModuleExportRequest, answer: ExportAnswer) => {
    runningWork.delete(exportRequest.request_id);
    if (answer.kind === "written") {
      core.deliverExportResult(exportRequest.job_id, answer.filename, answer.mime, answer.bytes);
    } else {
      core.deliverExportFailure(exportRequest.job_id, answer.failureJson);
    }
    scheduleWork();
  };

  /** Starts the exports the last request asked for (one at most). */
  const startExports = () => {
    for (
      let outsideExport = core.takeExportRequest();
      outsideExport;
      outsideExport = core.takeExportRequest()
    ) {
      const exportRequest = JSON.parse(outsideExport.requestJson) as ImportModuleExportRequest;
      const { documentBytes } = outsideExport;
      outsideExport.free();
      runningWork.set(
        exportRequest.request_id,
        importModuleHost.writeExport(exportRequest, documentBytes, (answer) =>
          deliverExport(exportRequest, answer),
        ),
      );
    }
  };

  const deliverSqlFormat = (
    sqlFormatRequest: ImportModuleSqlFormatRequest,
    answer: SqlFormatAnswer,
  ) => {
    runningWork.delete(sqlFormatRequest.request_id);
    if (answer.kind === "formatted") {
      core.deliverSqlFormatResult(sqlFormatRequest.job_id, answer.text);
    } else {
      core.deliverSqlFormatFailure(sqlFormatRequest.job_id, answer.failureJson);
    }
    scheduleWork();
  };

  /** Starts the formatting the last request asked for (one at most). */
  const startSqlFormats = () => {
    for (
      let requestJson = core.takeSqlFormatRequest();
      requestJson !== undefined;
      requestJson = core.takeSqlFormatRequest()
    ) {
      const sqlFormatRequest = JSON.parse(requestJson) as ImportModuleSqlFormatRequest;
      runningWork.set(
        sqlFormatRequest.request_id,
        importModuleHost.formatSql(sqlFormatRequest, (answer) =>
          deliverSqlFormat(sqlFormatRequest, answer),
        ),
      );
    }
  };

  const deliverCodeReading = (readingId: number, answer: CodeReadingAnswer) => {
    // The core drops the answer when it awaits another reading by now.
    if (answer.kind === "read") {
      core.deliverCodeReading(readingId, answer.answerJson);
    } else {
      core.deliverCodeReadingFailure(readingId, answer.failureJson);
    }
    scheduleWork();
  };

  /**
   * Starts what the core needs next for code mode: one reading at a time, and each text it wants
   * laid out (`dbml.format`).
   */
  function startCodeReadings() {
    for (
      let outsideCode = core.takeCodeReading();
      outsideCode;
      outsideCode = core.takeCodeReading()
    ) {
      const { readingId, requestJson, text, schemaJson } = outsideCode;
      outsideCode.free();
      importModuleHost.readCode({ readingId, requestJson, text, schemaJson }, (answer) =>
        deliverCodeReading(readingId, answer),
      );
    }
  }

  return (message: RequestMessage, postMessage) => {
    post = postMessage;
    const incoming = takeIncomingBytes(message);
    const requestId = (message as { id?: unknown } | null)?.id;
    const outgoing = readOutgoing(
      core.handleMessage(incoming.messageJson, incoming.bytes, incoming.byteLengths),
    );
    const isStats =
      memoryBytes !== undefined &&
      typeof requestId === "number" &&
      (message as { type?: unknown } | null)?.type === "stats";
    postAll(
      isStats
        ? outgoing.map((outgoingMessage) =>
            withWasmMemory(outgoingMessage, requestId, memoryBytes()),
          )
        : outgoing,
    );
    startParses(typeof requestId === "number" ? requestId : -1, incoming.bytes);
    startExports();
    startSqlFormats();
    startCodeReadings();
    limitWaitForCode();
    scheduleWork();
  };
}

/**
 * A CoreHandler that keeps every request until the core has loaded, then hands them over in
 * order. When loading fails, each request (kept or later) fails as `internal` with the reason.
 */
export function whenCoreLoaded(loading: Promise<CoreHandler>): CoreHandler {
  let loadedCore: CoreHandler | null = null;
  let loadProblem: string | null = null;
  const waiting: [RequestMessage, (message: CoreMessage) => void][] = [];
  const fail = (message: RequestMessage, post: (message: CoreMessage) => void) => {
    const requestId = (message as { id?: unknown } | null)?.id;
    if (typeof requestId !== "number") {
      return;
    }
    post({
      v: PROTOCOL_VERSION,
      id: requestId,
      ok: false,
      error: { code: "internal", message: `The WebAssembly core could not load: ${loadProblem}` },
    });
  };
  loading.then(
    (core) => {
      loadedCore = core;
      for (const [message, post] of waiting.splice(0)) {
        core(message, post);
      }
    },
    (error: unknown) => {
      loadProblem = error instanceof Error ? error.message : String(error);
      for (const [message, post] of waiting.splice(0)) {
        fail(message, post);
      }
    },
  );
  return (message, post) => {
    if (loadedCore) {
      loadedCore(message, post);
    } else if (loadProblem !== null) {
      fail(message, post);
    } else {
      waiting.push([message, post]);
    }
  };
}
