// The Rust core's adapter (CR-04, D1 of the rust-core-wasm plan) on a fake `WasmCore`: file bytes
// beside the JSON, one job slice per turn, and an import whose parse runs through the host.
import { describe, expect, test, vi } from "vitest";

import type { CoreMessage, RequestMessage } from "@dbtablesketch/core-protocol";

import type {
  CodeReadingAnswer,
  ExportAnswer,
  ImportModuleCodeReading,
  ImportModuleExportRequest,
  ImportModuleHost,
  ImportModuleSqlFormatRequest,
  ImportParseRequest,
  ImportParseStep,
  SqlFormatAnswer,
} from "./import-module-host";
import {
  createWasmCore,
  restoreOutgoingMessages,
  SAVE_WAIT_MILLISECONDS,
  takeIncomingBytes,
  whenCoreLoaded,
  type WasmCoreInstance,
  type WasmOutgoingMessages,
} from "./wasm-core";

function outgoing(
  messages: unknown[],
  buffers: Uint8Array[] = [],
): WasmOutgoingMessages & {
  isFreed: boolean;
} {
  const bytes = new Uint8Array(buffers.reduce((total, buffer) => total + buffer.byteLength, 0));
  let offset = 0;
  for (const buffer of buffers) {
    bytes.set(buffer, offset);
    offset += buffer.byteLength;
  }
  return {
    messagesJson: JSON.stringify(messages),
    bytes,
    byteLengths: Uint32Array.from(buffers.map((buffer) => buffer.byteLength)),
    isFreed: false,
    free() {
      this.isFreed = true;
    },
  };
}

const response = (id: number, result: unknown) => ({ v: 1, id, ok: true, revision: 0, result });
const progress = (done: number) => ({
  v: 1,
  event: "progress",
  revision: 0,
  payload: { done, total: 3 },
});

/**
 * A fake `WasmCore` that answers each request at once, except `import.parse`, which waits for a
 * parse from outside, as `core.wasm` does: it hands out one parse request, takes the steps and
 * answers on the next `runPendingWork` after the result.
 */
class FakeWasmCore implements WasmCoreInstance {
  readonly handled: { messageJson: string; bytes: Uint8Array; byteLengths: Uint32Array }[] = [];
  readonly calls: string[] = [];
  readonly returned: ReturnType<typeof outgoing>[] = [];
  /** Slices left in a job that runs in the core itself. */
  slicesLeft = 0;
  slicesRequestId = 0;
  private parseRequests: ImportParseRequest[] = [];
  private exportRequests: ImportModuleExportRequest[] = [];
  private sqlFormatRequests: ImportModuleSqlFormatRequest[] = [];
  /** The ids of `dbml.edit` requests whose text is to be read; one reading runs at a time. */
  private codeRequests: number[] = [];
  private isReadingCode = false;
  readonly freedCodeReadings: number[] = [];
  /** The last export asked for, which a `cancel` stops. */
  private waitingExportId: number | null = null;
  /** The answers of exports written or cancelled, and of formatted SQL, for the next slices. */
  private exportAnswers: unknown[] = [];
  private waitingParse: { jobId: string; requestId: number } | null = null;
  private deliveredSteps: unknown[] = [];

  private give(messages: unknown[], buffers: Uint8Array[] = []) {
    const result = outgoing(messages, buffers);
    this.returned.push(result);
    return result;
  }

  handleMessage(messageJson: string, bytes: Uint8Array, byteLengths: Uint32Array) {
    this.handled.push({ messageJson, bytes, byteLengths });
    const message = JSON.parse(messageJson) as RequestMessage;
    this.calls.push(`handle ${message.type}`);
    if (message.type === "serialize") {
      return this.give(
        [response(message.id, { bytes: { $bytes: 0 } })],
        [new TextEncoder().encode("saved")],
      );
    }
    if (message.type === "layout.auto") {
      this.slicesLeft = 3;
      this.slicesRequestId = message.id;
      return this.give([progress(0)]);
    }
    if (message.type === "cancel" && this.waitingExportId !== null) {
      this.exportAnswers.push({
        v: 1,
        id: this.waitingExportId,
        ok: false,
        error: { code: "cancelled", message: "Export was cancelled" },
      });
      this.waitingExportId = null;
      return this.give([response(message.id, {})]);
    }
    if (message.type === "cancel") {
      if (this.waitingParse) {
        this.deliveredSteps.push("cancelled");
      } else {
        this.slicesLeft = Math.min(this.slicesLeft, 1);
      }
      return this.give([response(message.id, {})]);
    }
    if (message.type === "import.parse") {
      this.waitingParse = { jobId: `job-${message.id}`, requestId: message.id };
      this.parseRequests.push({
        job_id: `job-${message.id}`,
        request_id: message.id,
        format: "sql",
        dialect: "postgresql",
        diagram_dialect: "postgresql",
      });
      return this.give([progress(0)]);
    }
    if (message.type === "dbml.edit") {
      this.codeRequests.push(message.id);
      return this.give([]);
    }
    if (message.type === "sql.format") {
      this.sqlFormatRequests.push({
        job_id: `job-${message.id}`,
        request_id: message.id,
        text: "select 1",
        dialect: "mysql",
        options: {},
      });
      return this.give([progress(0)]);
    }
    if (message.type === "save-behind-the-text") {
      this.waitingSaveId = message.id;
      return this.give([]);
    }
    if (message.type === "export") {
      this.waitingExportId = message.id;
      this.exportRequests.push({
        job_id: `job-${message.id}`,
        request_id: message.id,
        format: "laravel",
        scope: "all",
        options: {},
        exported_at: 1_798_070_398_000,
      });
      return this.give([progress(0)]);
    }
    return this.give([response(message.id, { type: message.type })]);
  }

  takeExportRequest() {
    const exportRequest = this.exportRequests.shift();
    return (
      exportRequest && {
        requestJson: JSON.stringify(exportRequest),
        documentBytes: new TextEncoder().encode("the diagram"),
        free: () => this.calls.push("free export"),
      }
    );
  }

  deliverExportResult(jobId: string, filename: string, mime: string, bytes: Uint8Array) {
    this.calls.push(`export ${jobId}`);
    this.exportAnswers.push(
      response(Number(jobId.slice("job-".length)), { filename, mime, bytes: [...bytes] }),
    );
    return true;
  }

  deliverExportFailure(jobId: string, failureJson: string) {
    this.calls.push(`export failure ${jobId} ${failureJson}`);
    return true;
  }

  takeSqlFormatRequest() {
    const sqlFormatRequest = this.sqlFormatRequests.shift();
    return sqlFormatRequest && JSON.stringify(sqlFormatRequest);
  }

  deliverSqlFormatResult(jobId: string, text: string) {
    this.calls.push(`sql format ${jobId}`);
    this.exportAnswers.push(response(Number(jobId.slice("job-".length)), { text }));
    return true;
  }

  deliverSqlFormatFailure(jobId: string, failureJson: string) {
    this.calls.push(`sql format failure ${jobId} ${failureJson}`);
    return true;
  }

  /** The save that waits for the DBML text, by its request id. */
  waitingSaveId: number | null = null;

  isWaitingForCode() {
    return this.waitingSaveId !== null;
  }

  stopWaitingForCode() {
    const saveId = this.waitingSaveId;
    this.waitingSaveId = null;
    this.calls.push("stop waiting");
    return this.give([response(saveId ?? -1, { bytes: "saved" })]);
  }

  takeCodeReading() {
    const readingId = this.codeRequests[0];
    if (this.isReadingCode || readingId === undefined) {
      return undefined;
    }
    this.isReadingCode = true;
    return {
      readingId,
      requestJson: `{"reading_id":${readingId}}`,
      text: "Table a {}",
      schemaJson: undefined,
      free: () => {
        this.freedCodeReadings.push(readingId);
      },
    };
  }

  deliverCodeReading(readingId: number, answerJson: string) {
    this.calls.push(`code ${readingId} ${answerJson}`);
    return this.answerCodeRequest(readingId);
  }

  deliverCodeReadingFailure(readingId: number, failureJson: string) {
    this.calls.push(`code failure ${readingId} ${failureJson}`);
    return this.answerCodeRequest(readingId);
  }

  private answerCodeRequest(readingId: number) {
    this.isReadingCode = false;
    this.codeRequests.shift();
    this.exportAnswers.push(response(readingId, { revision: readingId }));
    return true;
  }

  hasPendingWork() {
    return this.slicesLeft > 0 || this.deliveredSteps.length > 0 || this.exportAnswers.length > 0;
  }

  runPendingWork() {
    this.calls.push("slice");
    if (this.exportAnswers.length > 0) {
      return this.give([this.exportAnswers.shift()]);
    }
    const step = this.deliveredSteps.shift();
    if (step !== undefined && this.waitingParse) {
      const { requestId } = this.waitingParse;
      if (step === "cancelled") {
        this.waitingParse = null;
        return this.give([
          { v: 1, id: requestId, ok: false, error: { code: "cancelled", message: "Cancelled" } },
        ]);
      }
      if (typeof step === "object" && step !== null && "done" in step) {
        return this.give([progress((step as { done: number }).done)]);
      }
      this.waitingParse = null;
      return this.give([response(requestId, { parsed: step })]);
    }
    this.slicesLeft -= 1;
    return this.give(
      this.slicesLeft === 0
        ? [response(this.slicesRequestId, {})]
        : [progress(3 - this.slicesLeft)],
    );
  }

  takeImportParseRequests() {
    const parseRequests = this.parseRequests;
    this.parseRequests = [];
    return JSON.stringify(parseRequests);
  }

  deliverImportProgress(jobId: string, done: number) {
    this.calls.push(`progress ${jobId} ${done}`);
    if (this.waitingParse?.jobId !== jobId) {
      return false;
    }
    this.deliveredSteps.push({ done });
    return true;
  }

  deliverImportResult(jobId: string, parsedJson: string) {
    this.calls.push(`result ${jobId}`);
    if (this.waitingParse?.jobId !== jobId) {
      return false;
    }
    this.deliveredSteps.push(JSON.parse(parsedJson));
    return true;
  }

  deliverImportFailure(jobId: string, failureJson: string) {
    this.calls.push(`failure ${jobId} ${failureJson}`);
    return this.waitingParse?.jobId === jobId;
  }
}

/** A host that lets the test send each parse's steps and export's answer, and records stops. */
function fakeHost() {
  const parses: {
    parseRequest: ImportParseRequest;
    bytes: Uint8Array;
    sendStep: (step: ImportParseStep) => void;
    isStopped: boolean;
  }[] = [];
  const exports: {
    exportRequest: ImportModuleExportRequest;
    documentBytes: Uint8Array;
    sendAnswer: (answer: ExportAnswer) => void;
    isStopped: boolean;
  }[] = [];
  const sqlFormats: {
    sqlFormatRequest: ImportModuleSqlFormatRequest;
    sendAnswer: (answer: SqlFormatAnswer) => void;
    isStopped: boolean;
  }[] = [];
  const codeReadings: {
    codeReading: ImportModuleCodeReading;
    sendAnswer: (answer: CodeReadingAnswer) => void;
  }[] = [];
  const host: ImportModuleHost = {
    readCode(codeReading, onAnswer) {
      codeReadings.push({ codeReading, sendAnswer: onAnswer });
      return { stop() {} };
    },
    formatSql(sqlFormatRequest, onAnswer) {
      const sentSqlFormat = { sqlFormatRequest, sendAnswer: onAnswer, isStopped: false };
      sqlFormats.push(sentSqlFormat);
      return {
        stop() {
          sentSqlFormat.isStopped = true;
        },
      };
    },
    writeExport(exportRequest, documentBytes, onAnswer) {
      const sentExport = { exportRequest, documentBytes, sendAnswer: onAnswer, isStopped: false };
      exports.push(sentExport);
      return {
        stop() {
          sentExport.isStopped = true;
        },
      };
    },
    parse(parseRequest, bytes, onStep) {
      const parse = { parseRequest, bytes, sendStep: onStep, isStopped: false };
      parses.push(parse);
      return {
        stop() {
          parse.isStopped = true;
        },
      };
    },
  };
  return { host, parses, exports, sqlFormats, codeReadings };
}

function manualTurns() {
  const waitingRuns: (() => void)[] = [];
  return {
    scheduleTurn: (run: () => void) => waitingRuns.push(run),
    runNextTurn: () => waitingRuns.shift()?.(),
    runAllTurns: () => {
      while (waitingRuns.length > 0) {
        waitingRuns.shift()?.();
      }
    },
    waitingTurns: () => waitingRuns.length,
  };
}

function request(id: number, type: string, payload: Record<string, unknown> = {}): RequestMessage {
  return { v: 1, id, type, payload };
}

function startAdapter(memoryBytes?: () => number) {
  const core = new FakeWasmCore();
  const { host, parses, exports, sqlFormats, codeReadings } = fakeHost();
  const turns = manualTurns();
  const posted: CoreMessage[] = [];
  const handler = createWasmCore({
    core,
    importModuleHost: host,
    scheduleTurn: turns.scheduleTurn,
    memoryBytes,
  });
  const send = (message: RequestMessage) => handler(message, (sent) => posted.push(sent));
  return { core, parses, exports, sqlFormats, codeReadings, turns, posted, send };
}

describe("file bytes beside the JSON", () => {
  test("every ArrayBuffer becomes an index into the buffers, one after another", () => {
    const first = new TextEncoder().encode("ab").buffer;
    const second = new TextEncoder().encode("cde").buffer;
    const incoming = takeIncomingBytes({
      v: 1,
      id: 3,
      type: "test",
      payload: { bytes: first, nested: { more: second } },
    });
    expect(JSON.parse(incoming.messageJson)).toEqual({
      v: 1,
      id: 3,
      type: "test",
      payload: { bytes: { $bytes: 0 }, nested: { more: { $bytes: 1 } } },
    });
    expect(new TextDecoder().decode(incoming.bytes)).toBe("abcde");
    expect([...incoming.byteLengths]).toEqual([2, 3]);
  });

  test("a single buffer is read in place, not copied", () => {
    const fileBytes = new TextEncoder().encode("CREATE TABLE users (id int);").buffer;
    const incoming = takeIncomingBytes(request(1, "import.parse", { bytes: fileBytes }));
    expect(incoming.bytes.buffer).toBe(fileBytes);
  });

  test("a message without buffers has none", () => {
    const incoming = takeIncomingBytes(request(1, "hello", { client_version: "1" }));
    expect(incoming.bytes.byteLength).toBe(0);
    expect([...incoming.byteLengths]).toEqual([]);
  });

  test("outgoing indexes come back as their own ArrayBuffers", () => {
    const bytes = new TextEncoder().encode("savedjson");
    const [message] = restoreOutgoingMessages(
      JSON.stringify([
        {
          v: 1,
          id: 2,
          ok: true,
          revision: 0,
          result: { bytes: { $bytes: 1 }, other: { $bytes: 0 } },
        },
      ]),
      bytes,
      Uint32Array.from([5, 4]),
    );
    const result = (message as { result: { bytes: ArrayBuffer; other: ArrayBuffer } }).result;
    expect(result.bytes).toBeInstanceOf(ArrayBuffer);
    expect(new TextDecoder().decode(result.bytes)).toBe("json");
    expect(new TextDecoder().decode(result.other)).toBe("saved");
  });
});

describe("WASM core adapter", () => {
  test("posts each answer with its bytes restored and frees what the module returned", () => {
    const { core, posted, send } = startAdapter();
    send(request(1, "hello", { client_version: "1" }));
    send(request(2, "serialize", { format: "dbtablesketch" }));
    expect(posted[0]).toMatchObject({ id: 1, ok: true, result: { type: "hello" } });
    const saved = (posted[1] as { result: { bytes: ArrayBuffer } }).result.bytes;
    expect(new TextDecoder().decode(saved)).toBe("saved");
    expect(core.returned.every((returned) => returned.isFreed)).toBe(true);
  });

  test("sends a request's file bytes beside its JSON", () => {
    const { core, send } = startAdapter();
    send(request(1, "open", { bytes: new TextEncoder().encode("{}").buffer }));
    const [handled] = core.handled;
    expect(JSON.parse(handled?.messageJson ?? "")).toMatchObject({
      payload: { bytes: { $bytes: 0 } },
    });
    expect(new TextDecoder().decode(handled?.bytes)).toBe("{}");
    expect([...(handled?.byteLengths ?? [])]).toEqual([2]);
  });

  test("a job advances one slice per turn, and a message sent between turns reaches the core between slices", () => {
    const { core, turns, posted, send } = startAdapter();
    send(request(1, "layout.auto"));
    expect(core.calls).toEqual(["handle layout.auto"]);
    expect(turns.waitingTurns()).toBe(1);

    turns.runNextTurn();
    expect(core.calls).toEqual(["handle layout.auto", "slice"]);
    expect(turns.waitingTurns()).toBe(1);

    send(request(2, "cancel", { request_id: 1 }));
    expect(turns.waitingTurns()).toBe(1);
    turns.runAllTurns();
    expect(core.calls).toEqual(["handle layout.auto", "slice", "handle cancel", "slice"]);
    expect(posted.filter((message) => "id" in message).map((message) => message.id)).toEqual([
      2, 1,
    ]);
  });

  test("an import's parse runs through the host over the request's own bytes, and its steps reach the core", () => {
    const { core, parses, turns, posted, send } = startAdapter();
    const sqlBytes = new TextEncoder().encode("CREATE TABLE users (id int);");
    send(request(4, "import.parse", { bytes: sqlBytes.slice().buffer, format: "sql" }));
    expect(parses).toHaveLength(1);
    expect(parses[0]?.parseRequest).toMatchObject({ job_id: "job-4", request_id: 4 });
    expect([...(parses[0]?.bytes ?? [])]).toEqual([...sqlBytes]);
    expect(turns.waitingTurns()).toBe(0);

    parses[0]?.sendStep({ kind: "working", done: 1, total: 3 });
    expect(core.calls.at(-1)).toBe("progress job-4 1");
    turns.runAllTurns();
    parses[0]?.sendStep({ kind: "finished", parsedJson: '{"tables":2}' });
    expect(core.calls.at(-1)).toBe("result job-4");
    turns.runAllTurns();

    expect(posted.map((message) => ("event" in message ? message.event : message.id))).toEqual([
      "progress",
      "progress",
      4,
    ]);
    expect(posted.at(-1)).toMatchObject({ ok: true, result: { parsed: { tables: 2 } } });
    expect(parses[0]?.isStopped).toBe(false);
  });

  test("a parse failure from the host reaches the core as JSON text", () => {
    const { core, parses, send } = startAdapter();
    send(request(4, "import.parse", { bytes: new ArrayBuffer(1), format: "sql" }));
    parses[0]?.sendStep({ kind: "failed", failureJson: '{"code":"parse_error","message":"Bad"}' });
    expect(core.calls.at(-1)).toBe('failure job-4 {"code":"parse_error","message":"Bad"}');
  });

  test("a cancelled import stops its parse in the host", () => {
    const { parses, turns, posted, send } = startAdapter();
    send(request(4, "import.parse", { bytes: new ArrayBuffer(1), format: "sql" }));
    send(request(5, "cancel", { request_id: 4 }));
    turns.runAllTurns();
    expect(posted.at(-1)).toMatchObject({ id: 4, ok: false, error: { code: "cancelled" } });
    expect(parses[0]?.isStopped).toBe(true);
  });
});

describe("exports written in export.wasm", () => {
  test("EX-03.1 an export runs through the host over the core's document, beside a parse, and its file reaches the core", () => {
    const { core, parses, exports, turns, posted, send } = startAdapter();
    send(request(4, "import.parse", { bytes: new ArrayBuffer(1), format: "sql" }));
    send(request(5, "export", { format: "laravel", scope: "all" }));
    expect(exports).toHaveLength(1);
    expect(exports[0]?.exportRequest).toMatchObject({ job_id: "job-5", request_id: 5 });
    expect(new TextDecoder().decode(exports[0]?.documentBytes)).toBe("the diagram");
    expect(core.calls.at(-1)).toBe("free export");
    expect(turns.waitingTurns()).toBe(0);

    exports[0]?.sendAnswer({
      kind: "written",
      filename: "Shop.zip",
      mime: "application/zip",
      bytes: Uint8Array.from([80, 75]),
    });
    turns.runAllTurns();
    expect(posted.at(-1)).toMatchObject({
      id: 5,
      result: { filename: "Shop.zip", mime: "application/zip", bytes: [80, 75] },
    });
    expect(exports[0]?.isStopped).toBe(false);
    expect(parses[0]?.isStopped).toBe(false);
  });

  test("TL-01.2 SQL to format runs through the host beside a parse, and its text or failure reaches the core", () => {
    const { core, parses, sqlFormats, turns, posted, send } = startAdapter();
    send(request(4, "import.parse", { bytes: new ArrayBuffer(1), format: "sql" }));
    send(request(5, "sql.format", { text: "select 1", dialect: "mysql" }));
    send(request(6, "sql.format", { text: "select '", dialect: "mysql" }));
    expect(sqlFormats.map((sent) => sent.sqlFormatRequest.job_id)).toEqual(["job-5", "job-6"]);
    expect(turns.waitingTurns()).toBe(0);
    sqlFormats[0]?.sendAnswer({ kind: "formatted", text: "select\n  1\n" });
    turns.runAllTurns();
    expect(posted.at(-1)).toMatchObject({ id: 5, result: { text: "select\n  1\n" } });
    const failure = '{"code":"parse_error","message":"Bad"}';
    sqlFormats[1]?.sendAnswer({ kind: "failed", failureJson: failure });
    expect(core.calls.at(-1)).toBe(`sql format failure job-6 ${failure}`);
    expect(sqlFormats[0]?.isStopped).toBe(false);
    expect(parses[0]?.isStopped).toBe(false);
  });

  test("CM-03.5 texts of code mode are read one after another through the host, each answered in its turn", () => {
    const { core, codeReadings, turns, posted, send } = startAdapter();
    send(request(5, "dbml.edit", { changes: [], editor_revision: 1 }));
    send(request(6, "dbml.edit", { changes: [], editor_revision: 2 }));
    const first = {
      readingId: 5,
      requestJson: '{"reading_id":5}',
      text: "Table a {}",
      schemaJson: undefined,
    };
    expect(codeReadings.map((sent) => sent.codeReading)).toEqual([first]);
    expect(core.freedCodeReadings).toEqual([5]);
    codeReadings[0]?.sendAnswer({ kind: "read", answerJson: '{"read":{}}' });
    expect(core.calls.at(-1)).toBe('code 5 {"read":{}}');
    turns.runNextTurn();
    expect(posted.at(-1)).toMatchObject({ id: 5, result: { revision: 5 } });
    expect(codeReadings.map((sent) => sent.codeReading.readingId)).toEqual([5, 6]);
    codeReadings[1]?.sendAnswer({ kind: "failed", failureJson: "{}" });
    expect(core.calls.at(-1)).toBe("code failure 6 {}");
    turns.runAllTurns();
    expect(posted.at(-1)).toMatchObject({ id: 6 });
  });

  test("CM-03.7 a save that waits for the DBML text is answered after the time limit, and a wait that ended is not", () => {
    vi.useFakeTimers();
    try {
      const { core, posted, send } = startAdapter();
      send(request(4, "save-behind-the-text"));
      vi.advanceTimersByTime(SAVE_WAIT_MILLISECONDS - 1);
      expect(posted).toEqual([]);
      // Another request does not make the wait longer.
      send(request(5, "undo"));
      vi.advanceTimersByTime(1);
      expect(posted.at(-1)).toEqual(response(4, { bytes: "saved" }));

      send(request(6, "save-behind-the-text"));
      core.waitingSaveId = null;
      send(request(7, "undo"));
      vi.advanceTimersByTime(2 * SAVE_WAIT_MILLISECONDS);
      expect(core.calls.filter((call) => call === "stop waiting")).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a cancelled export stops in the host", () => {
    const { exports, turns, posted, send } = startAdapter();
    send(request(5, "export", { format: "sql", scope: "all" }));
    send(request(6, "cancel", { request_id: 5 }));
    turns.runAllTurns();
    expect(posted.at(-1)).toMatchObject({ id: 5, ok: false, error: { code: "cancelled" } });
    expect(exports[0]?.isStopped).toBe(true);
  });

  test("an export's failure reaches the core as JSON text", () => {
    const { core, exports, send } = startAdapter();
    send(request(5, "export", { format: "laravel", scope: "all" }));
    exports[0]?.sendAnswer({ kind: "failed", failureJson: '{"code":"internal","message":"Bad"}' });
    expect(core.calls.at(-1)).toBe('export failure job-5 {"code":"internal","message":"Bad"}');
  });
});

describe("requests before the core loads", () => {
  test("wait and reach the core in order once it has loaded", async () => {
    let finishLoading: (
      core: (message: RequestMessage, post: (message: CoreMessage) => void) => void,
    ) => void = () => {};
    const handled: number[] = [];
    const handler = whenCoreLoaded(
      new Promise((resolve) => {
        finishLoading = resolve;
      }),
    );
    handler(request(1, "hello"), () => {});
    handler(request(2, "new"), () => {});
    expect(handled).toEqual([]);
    finishLoading((message) => handled.push(message.id));
    await Promise.resolve();
    handler(request(3, "stats"), () => {});
    expect(handled).toEqual([1, 2, 3]);
  });

  test("fail as internal with the reason when the module cannot load", async () => {
    const posted: CoreMessage[] = [];
    const handler = whenCoreLoaded(Promise.reject(new Error("HTTP 404")));
    handler(request(1, "hello"), (message) => posted.push(message));
    await new Promise((resolve) => setTimeout(resolve, 0));
    handler(request(2, "new"), (message) => posted.push(message));
    expect(posted).toEqual(
      [1, 2].map((id) => ({
        v: 1,
        id,
        ok: false,
        error: { code: "internal", message: "The WebAssembly core could not load: HTTP 404" },
      })),
    );
  });
});

describe("WebAssembly memory in stats", () => {
  test("CR-04.11 stats answers with the memory both modules use now, and no other answer changes", () => {
    let memoryBytes = 1_114_112;
    const { posted, send } = startAdapter(() => memoryBytes);

    send(request(1, "stats"));
    memoryBytes = 2_228_224;
    send(request(2, "stats"));
    send(request(3, "hello"));

    expect(posted).toEqual([
      response(1, { type: "stats", wasm_memory_bytes: 1_114_112 }),
      response(2, { type: "stats", wasm_memory_bytes: 2_228_224 }),
      response(3, { type: "hello" }),
    ]);
  });

  test("CR-04.11 without a memory reader stats keeps the core's own answer", () => {
    const { posted, send } = startAdapter();

    send(request(1, "stats"));

    expect(posted).toEqual([response(1, { type: "stats" })]);
  });
});
