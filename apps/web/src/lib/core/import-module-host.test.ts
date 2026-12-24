// The hosts that run the import worker's modules (D1, D16 of the rust-core-wasm plan), on a fake parser module:
// in the import worker one slice per turn, the steps it reports, stopping and failures; from the
// core worker by messages over a real MessagePort, waiting for the module (CR-04.6); a crash on a
// statement and the parse sent again without it, and the parse failed after the time limit
// (CR-04.7, CR-04.8).
import { describe, expect, test } from "vitest";

import {
  exportFailureAfterWorkerStop,
  exportLoadFailureMessage,
  exportTimedOutFailureJson,
  importParseStepFrom,
  importWorkerHost,
  inWorkerImportModuleHost,
  isImportWorkerConnection,
  isImportWorkerReport,
  MAXIMUM_FAILED_STATEMENTS,
  messageChannelTurns,
  parseAfterWorkerStop,
  serveImportModuleWork,
  timedOutFailureJson,
  type ExportAnswer,
  type DbmlModuleClasses,
  type ExportModuleClasses,
  type ImportModuleClasses,
  type ImportModuleCrash,
  type ImportModuleExportRequest,
  type ImportParseRequest,
  type ImportParseStep,
  type ImportWorkerReport,
  type InWorkerParseStep,
  type StatementWatch,
  type WasmExportAnswer,
  type WasmImportParserConstructor,
} from "./import-module-host";

const parseRequest: ImportParseRequest = {
  job_id: "job-1",
  request_id: 7,
  format: "sql",
  dialect: "postgresql",
  diagram_dialect: null,
};

/** Turns run only when the test says so, so it can count slices between them. */
function manualTurns() {
  const waitingRuns: (() => void)[] = [];
  return {
    scheduleTurn: (run: () => void) => waitingRuns.push(run),
    runNextTurn: () => waitingRuns.shift()?.(),
    waitingTurns: () => waitingRuns.length,
  };
}

/** An `advance` that reads statements `statements` and crashes inside the last with `error`. */
type CrashOnStatement = { statements: number[]; error: Error };

/**
 * A parser module whose parsers return these `advance` texts in order; an Error is thrown, and a
 * CrashOnStatement tells the watch about its statements before it throws.
 */
function fakeParserModule(advanceTexts: (string | Error | CrashOnStatement)[]) {
  const made: {
    parseRequestJson: string;
    bytes: Uint8Array;
    advances: number;
    isFreed: boolean;
  }[] = [];
  const Parser = class {
    readonly record;
    watch: StatementWatch | null = null;
    constructor(parseRequestJson: string, bytes: Uint8Array) {
      this.record = { parseRequestJson, bytes, advances: 0, isFreed: false };
      made.push(this.record);
    }
    advance(): string {
      const next = advanceTexts[this.record.advances] ?? new Error("no more steps");
      this.record.advances += 1;
      if (next instanceof Error) {
        throw next;
      }
      if (typeof next === "object") {
        for (const [position, statement] of next.statements.entries()) {
          this.watch?.statementStarts(statement);
          if (position < next.statements.length - 1) {
            this.watch?.statementEnds();
          }
        }
        throw next.error;
      }
      return next;
    }
    watchStatements(watch: StatementWatch): void {
      this.watch = watch;
    }
    free(): void {
      this.record.isFreed = true;
    }
  } satisfies WasmImportParserConstructor;
  /** The exports written, and what the next ones give back: an Error is thrown. */
  const exportsWritten: { request: ImportModuleExportRequest; documentText: string }[] = [];
  const exportAnswers: (Partial<WasmExportAnswer> | Error)[] = [];
  let freedAnswers = 0;
  const classes: ImportModuleClasses & DbmlModuleClasses & ExportModuleClasses = {
    WasmImportParser: Parser,
    WasmSqlFormatter: {
      format() {
        throw new Error("import-module-host-sql-format.test.ts has the formatter's tests");
      },
    },
    WasmCodeReader: class {
      read(): string {
        throw new Error("import-module-host-code-reading.test.ts has the reader's tests");
      }
      tidy(): void {}
    },
    WasmExportWriter: {
      write(requestJson, documentBytes) {
        exportsWritten.push({
          request: JSON.parse(requestJson) as ImportModuleExportRequest,
          documentText: new TextDecoder().decode(documentBytes),
        });
        const next = exportAnswers.shift() ?? new Error("no more answers");
        if (next instanceof Error) {
          throw next;
        }
        return {
          filename: "",
          mime: "",
          bytes: new Uint8Array(),
          failureJson: undefined,
          ...next,
          free() {
            freedAnswers += 1;
          },
        };
      },
    },
  };
  return { classes, made, exportsWritten, exportAnswers, freedAnswers: () => freedAnswers };
}

const exportRequest: ImportModuleExportRequest = {
  job_id: "job-9",
  request_id: 12,
  format: "laravel",
  scope: "all",
  options: {},
  exported_at: 1_798_070_398_000,
};

const documentBytes = new TextEncoder().encode('{"name":"Shop"}');

/** An export as the module gives it back. */
const writtenExport = () => ({
  filename: "Shop.zip",
  mime: "application/zip",
  bytes: Uint8Array.from([80, 75, 0, 255]),
});

/** Lets the module's loading promise settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("import parse steps", () => {
  test("a working step is read as JSON", () => {
    expect(importParseStepFrom('{"working":{"done":3,"total":10}}')).toEqual({
      kind: "working",
      done: 3,
      total: 10,
    });
  });

  test("a finished step keeps the parsed import as the module's own JSON text", () => {
    expect(importParseStepFrom('{"finished":{"format":"sql","tables":[]}}')).toEqual({
      kind: "finished",
      parsedJson: '{"format":"sql","tables":[]}',
    });
  });

  test("a failed step keeps the failure as JSON text", () => {
    expect(importParseStepFrom('{"failed":{"code":"parse_error","message":"Bad"}}')).toEqual({
      kind: "failed",
      failureJson: '{"code":"parse_error","message":"Bad"}',
    });
  });

  test("text that is no step fails the parse as internal", () => {
    const step = importParseStepFrom("not json");
    expect(step.kind).toBe("failed");
    expect(JSON.parse((step as { failureJson: string }).failureJson)).toMatchObject({
      code: "internal",
    });
  });
});

describe("in-worker import module host", () => {
  test("a DBML text is parsed by the DBML module, other formats by the import module and exports by the export module", async () => {
    const importParser = fakeParserModule(['{"finished":{"format":"sql"}}']);
    const dbmlParser = fakeParserModule([
      '{"finished":{"format":"dbml"}}',
      '{"finished":{"format":"dbml"}}',
    ]);
    const exportWriter = fakeParserModule([]);
    exportWriter.exportAnswers.push(writtenExport());
    const classesOf = {
      import: importParser.classes,
      dbml: dbmlParser.classes,
      export: exportWriter.classes,
    };
    const loads: string[] = [];
    const host = inWorkerImportModuleHost((moduleName: keyof typeof classesOf) => {
      loads.push(moduleName);
      return Promise.resolve(classesOf[moduleName]);
    }, messageChannelTurns());
    const parse = (format: string) =>
      new Promise((resolve) => {
        host.parse({ ...parseRequest, format }, new Uint8Array(), resolve);
      });
    expect(await parse("sql")).toMatchObject({ parsedJson: '{"format":"sql"}' });
    await new Promise((resolve) => {
      host.writeExport(exportRequest, documentBytes, resolve);
    });
    expect(exportWriter.exportsWritten).toHaveLength(1);
    expect(loads).toEqual(["import", "export"]);
    expect(await parse("dbml")).toMatchObject({ parsedJson: '{"format":"dbml"}' });
    expect(await parse("dbml")).toMatchObject({ parsedJson: '{"format":"dbml"}' });
    expect(loads).toEqual(["import", "export", "dbml"]);
  });

  test("loads the module once, advances one slice per turn and ends with the finished step", async () => {
    const { classes, made } = fakeParserModule([
      '{"working":{"done":1,"total":3}}',
      '{"working":{"done":2,"total":3}}',
      '{"finished":{"format":"sql"}}',
    ]);
    let loads = 0;
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => {
      loads += 1;
      return Promise.resolve(classes);
    }, turns.scheduleTurn);
    const steps: InWorkerParseStep[] = [];
    const bytes = new TextEncoder().encode("CREATE TABLE users (id int);");

    host.parse(parseRequest, bytes, (step) => steps.push(step));
    await settle();
    expect(made).toHaveLength(1);
    expect(JSON.parse(made[0]?.parseRequestJson ?? "")).toEqual(parseRequest);
    expect(made[0]?.bytes).toBe(bytes);
    expect(made[0]?.advances).toBe(0);

    turns.runNextTurn();
    expect(made[0]?.advances).toBe(1);
    expect(steps).toEqual([{ kind: "working", done: 1, total: 3 }]);
    turns.runNextTurn();
    turns.runNextTurn();
    expect(steps.at(-1)).toEqual({ kind: "finished", parsedJson: '{"format":"sql"}' });
    expect(made[0]?.isFreed).toBe(true);
    expect(turns.waitingTurns()).toBe(0);

    host.parse(parseRequest, bytes, () => {});
    await settle();
    expect(loads).toBe(1);
  });

  test("a stopped parse reports nothing more and frees its parser", async () => {
    const { classes, made } = fakeParserModule([
      '{"working":{"done":1,"total":3}}',
      '{"working":{"done":2,"total":3}}',
    ]);
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn);
    const steps: InWorkerParseStep[] = [];
    const running = host.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await settle();
    turns.runNextTurn();
    running.stop();
    turns.runNextTurn();
    expect(steps).toHaveLength(1);
    expect(made[0]?.advances).toBe(1);
    expect(made[0]?.isFreed).toBe(true);
  });

  test("a parse stopped before the module loads never starts", async () => {
    const { classes, made } = fakeParserModule([]);
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn);
    host.parse(parseRequest, new Uint8Array(), () => {}).stop();
    await settle();
    expect(made).toHaveLength(0);
  });

  test("a module that fails to load fails the parse as internal and loads again next time", async () => {
    const { classes } = fakeParserModule(['{"finished":{}}']);
    const turns = manualTurns();
    let loads = 0;
    const host = inWorkerImportModuleHost(() => {
      loads += 1;
      return loads === 1
        ? Promise.reject<typeof classes>(new Error("offline"))
        : Promise.resolve(classes);
    }, turns.scheduleTurn);
    const steps: InWorkerParseStep[] = [];
    host.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await settle();
    expect(steps).toHaveLength(1);
    expect(steps[0]?.kind).toBe("failed");
    expect(JSON.parse((steps[0] as { failureJson: string }).failureJson)).toEqual({
      code: "internal",
      message: "The import module could not load: offline",
    });

    host.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await settle();
    turns.runNextTurn();
    expect(loads).toBe(2);
    expect(steps.at(-1)).toEqual({ kind: "finished", parsedJson: "{}" });
  });

  test("IM-09.7 a DBML module that fails to load says what to do, and the next DBML text loads it again", async () => {
    const { classes } = fakeParserModule(['{"finished":{}}']);
    const turns = manualTurns();
    let loads = 0;
    const host = inWorkerImportModuleHost(() => {
      loads += 1;
      return loads === 1
        ? Promise.reject<typeof classes>(new Error("Failed to fetch"))
        : Promise.resolve(classes);
    }, turns.scheduleTurn);
    const steps: InWorkerParseStep[] = [];
    const parseDbml = () =>
      host.parse({ ...parseRequest, format: "dbml" }, new Uint8Array(), (step) => steps.push(step));
    parseDbml();
    await settle();
    expect(JSON.parse((steps[0] as { failureJson: string }).failureJson)).toEqual({
      code: "internal",
      message:
        "The part of the app that reads DBML could not be loaded. Check your connection, then read the text again.",
    });

    parseDbml();
    await settle();
    turns.runNextTurn();
    expect(loads).toBe(2);
    expect(steps.at(-1)).toEqual({ kind: "finished", parsedJson: "{}" });
  });

  test("a parse that traps outside any statement ends with a crash and its parser is left alone", async () => {
    const { classes, made } = fakeParserModule([new Error("unreachable executed")]);
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn);
    const steps: InWorkerParseStep[] = [];
    host.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await settle();
    turns.runNextTurn();
    expect(steps).toEqual([
      { kind: "crashed", statementIndex: null, reason: "the reader stopped: unreachable executed" },
    ]);
    // A crashed instance is never called again, not even to free.
    expect(made[0]?.isFreed).toBe(false);
  });

  test("CR-04.7 a statement that overflows the stack ends the parse with a crash naming that statement", async () => {
    const { classes } = fakeParserModule([
      '{"working":{"done":3,"total":9}}',
      { statements: [3, 4], error: new RangeError("Maximum call stack size exceeded") },
    ]);
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn);
    const steps: InWorkerParseStep[] = [];
    host.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await settle();
    turns.runNextTurn();
    turns.runNextTurn();
    expect(steps).toEqual([
      { kind: "working", done: 3, total: 9 },
      { kind: "crashed", statementIndex: 4, reason: "it is nested too deeply to read here" },
    ]);
  });

  test("CR-04.7 after a crash every other parse stops without a step and no new parse starts", async () => {
    const crashing = fakeParserModule([
      { statements: [0], error: new RangeError("Maximum call stack size exceeded") },
    ]);
    const turns = manualTurns();
    let loads = 0;
    const host = inWorkerImportModuleHost(() => {
      loads += 1;
      return Promise.resolve(crashing.classes);
    }, turns.scheduleTurn);
    const crashedSteps: InWorkerParseStep[] = [];
    const otherSteps: InWorkerParseStep[] = [];
    host.parse(parseRequest, new Uint8Array(), (step) => crashedSteps.push(step));
    host.parse(parseRequest, new Uint8Array(), (step) => otherSteps.push(step));
    await settle();
    turns.runNextTurn();
    turns.runNextTurn();
    expect(crashedSteps).toHaveLength(1);
    expect(otherSteps).toEqual([]);
    expect(crashing.made[1]?.advances).toBe(0);

    const laterSteps: InWorkerParseStep[] = [];
    host.parse(parseRequest, new Uint8Array(), (step) => laterSteps.push(step));
    await settle();
    expect(turns.waitingTurns()).toBe(0);
    expect(crashing.made).toHaveLength(2);
    expect(laterSteps).toEqual([]);
    expect(loads).toBe(1);
  });

  test("CR-04.8 every slice is announced before it runs", async () => {
    const { classes } = fakeParserModule([
      '{"working":{"done":1,"total":2}}',
      '{"finished":{"format":"sql"}}',
    ]);
    const turns = manualTurns();
    const announced: number[] = [];
    let advancesSeen = 0;
    const host = inWorkerImportModuleHost(
      () => Promise.resolve(classes),
      turns.scheduleTurn,
      () => announced.push(advancesSeen),
    );
    host.parse(parseRequest, new Uint8Array(), () => {
      advancesSeen += 1;
    });
    await settle();
    expect(announced).toEqual([]);
    turns.runNextTurn();
    turns.runNextTurn();
    expect(announced).toEqual([0, 1]);
  });
});

describe("message channel turns", () => {
  test("runs each function on a later turn, in order", async () => {
    const scheduleTurn = messageChannelTurns();
    const runs: string[] = [];
    await new Promise<void>((resolve) => {
      scheduleTurn(() => runs.push("first"));
      scheduleTurn(() => {
        runs.push("second");
        resolve();
      });
      runs.push("now");
    });
    expect(runs).toEqual(["now", "first", "second"]);
  });
});

/** A module load the test lets finish when it chooses, counting how often it started. */
function heldModuleLoad<Module>(module: Module) {
  let release: () => void = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let loads = 0;
  return {
    load: async () => {
      loads += 1;
      await released;
      return module;
    },
    release,
    loads: () => loads,
  };
}

/** The core worker's host connected to an import worker's side over a real MessageChannel. */
function connectedHosts(
  importHost: ReturnType<typeof inWorkerImportModuleHost>,
  reports: ImportWorkerReport[] = [],
) {
  const channel = new MessageChannel();
  const coreWorkerHost = importWorkerHost();
  serveImportModuleWork(channel.port2, importHost, (report) => reports.push(report));
  return { coreWorkerHost, connect: () => coreWorkerHost.connect(channel.port1), channel };
}

/** Waits until `condition` holds, a few event loop turns at a time. */
async function until(condition: () => boolean) {
  for (let turn = 0; turn < 200 && !condition(); turn += 1) {
    await settle();
  }
  expect(condition()).toBe(true);
}

describe("import worker host", () => {
  test("CR-04.6 a parse sent before the module is ready waits for the one load, then succeeds", async () => {
    const { classes, made } = fakeParserModule([
      '{"working":{"done":1,"total":2}}',
      '{"finished":{"format":"sql"}}',
    ]);
    const moduleLoad = heldModuleLoad(classes);
    const hosts = connectedHosts(inWorkerImportModuleHost(moduleLoad.load, messageChannelTurns()));
    hosts.connect();
    const steps: ImportParseStep[] = [];
    const secondSteps: ImportParseStep[] = [];
    const bytes = new TextEncoder().encode("CREATE TABLE users (id int);");

    hosts.coreWorkerHost.parse(parseRequest, bytes, (step) => steps.push(step));
    hosts.coreWorkerHost.parse({ ...parseRequest, job_id: "job-2" }, new Uint8Array(), (step) =>
      secondSteps.push(step),
    );
    // The bytes are copied to the import worker: the host keeps them to send the parse again.
    expect(bytes.byteLength).toBe(28);
    await settle();
    await settle();
    expect(steps).toEqual([]);
    expect(made).toHaveLength(0);

    moduleLoad.release();
    await until(() => steps.length === 2 && secondSteps.length > 0);
    expect(steps).toEqual([
      { kind: "working", done: 1, total: 2 },
      { kind: "finished", parsedJson: '{"format":"sql"}' },
    ]);
    expect(new TextDecoder().decode(made[0]?.bytes)).toBe("CREATE TABLE users (id int);");
    expect(JSON.parse(made[0]?.parseRequestJson ?? "")).toEqual(parseRequest);
    expect(moduleLoad.loads()).toBe(1);
    hosts.channel.port1.close();
  });

  test("CR-04.6 a parse stopped while it waits for the module never starts and reports nothing", async () => {
    const { classes, made } = fakeParserModule(['{"finished":{}}']);
    const moduleLoad = heldModuleLoad(classes);
    const hosts = connectedHosts(inWorkerImportModuleHost(moduleLoad.load, messageChannelTurns()));
    hosts.connect();
    const steps: ImportParseStep[] = [];

    const running = hosts.coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) =>
      steps.push(step),
    );
    await settle();
    running.stop();
    await settle();
    moduleLoad.release();
    // A later parse shows the module has arrived and the stopped one was skipped.
    const laterSteps: ImportParseStep[] = [];
    hosts.coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => laterSteps.push(step));
    await until(() => laterSteps.length === 1);
    expect(made).toHaveLength(1);
    expect(steps).toEqual([]);
    hosts.channel.port1.close();
  });

  test("a parse started before the import worker is connected is sent once it is", async () => {
    const { classes } = fakeParserModule(['{"finished":{"format":"sql"}}']);
    const hosts = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(classes), messageChannelTurns()),
    );
    const steps: ImportParseStep[] = [];
    hosts.coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await settle();
    expect(steps).toEqual([]);

    hosts.connect();
    await until(() => steps.length === 1);
    expect(steps).toEqual([{ kind: "finished", parsedJson: '{"format":"sql"}' }]);
    hosts.channel.port1.close();
  });

  test("a stopped parse stops in the import worker and no step after it is reported", async () => {
    const { classes, made } = fakeParserModule([
      '{"working":{"done":1,"total":3}}',
      '{"working":{"done":2,"total":3}}',
    ]);
    const turns = manualTurns();
    const hosts = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn),
    );
    hosts.connect();
    const steps: ImportParseStep[] = [];
    const running = hosts.coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) =>
      steps.push(step),
    );
    await until(() => turns.waitingTurns() === 1);
    turns.runNextTurn();
    await until(() => steps.length === 1);

    running.stop();
    await until(() => made[0]?.isFreed === true);
    turns.runNextTurn();
    await settle();
    expect(steps).toEqual([{ kind: "working", done: 1, total: 3 }]);
    expect(made[0]?.advances).toBe(1);
    hosts.channel.port1.close();
  });

  test("the connection message carries a port and is told apart from protocol requests", () => {
    const channel = new MessageChannel();
    expect(isImportWorkerConnection({ importWorkerPort: channel.port1 })).toBe(true);
    expect(isImportWorkerConnection({ v: 1, id: 1, type: "hello", payload: {} })).toBe(false);
    expect(isImportWorkerConnection(null)).toBe(false);
    channel.port1.close();
  });
});

describe("parses after the import worker stopped", () => {
  const crash = (statementIndex: number | null) => ({
    kind: "crashed" as const,
    workId: 3,
    statementIndex,
    reason: "it is nested too deeply to read here",
  });

  test("CR-04.7 the parse that crashed on a statement is sent again with that statement failed", () => {
    expect(parseAfterWorkerStop(3, parseRequest, crash(4))).toEqual({
      resend: {
        ...parseRequest,
        failed_statements: [{ index: 4, reason: "it is nested too deeply to read here" }],
      },
    });
    const once = { ...parseRequest, failed_statements: [{ index: 4, reason: "deep" }] };
    expect(parseAfterWorkerStop(3, once, crash(9))).toEqual({
      resend: {
        ...parseRequest,
        failed_statements: [
          { index: 4, reason: "deep" },
          { index: 9, reason: "it is nested too deeply to read here" },
        ],
      },
    });
  });

  test("CR-04.7 another parse in the crashed worker is sent again as it was", () => {
    expect(parseAfterWorkerStop(5, parseRequest, crash(4))).toEqual({ resend: parseRequest });
  });

  test("a crash outside any statement fails the whole import with the reason", () => {
    const outcome = parseAfterWorkerStop(3, parseRequest, crash(null));
    expect(JSON.parse((outcome as { failureJson: string }).failureJson)).toEqual({
      code: "internal",
      message: "The import stopped while reading this file (it is nested too deeply to read here).",
    });
  });

  test("the retries are bounded: too many failed statements, or the same one again, fail the import", () => {
    const failedStatements = Array.from({ length: MAXIMUM_FAILED_STATEMENTS }, (_, index) => ({
      index,
      reason: "deep",
    }));
    const tooMany = parseAfterWorkerStop(
      3,
      { ...parseRequest, failed_statements: failedStatements },
      crash(50),
    );
    expect(JSON.parse((tooMany as { failureJson: string }).failureJson)).toMatchObject({
      code: "internal",
      message: expect.stringContaining(`more than ${MAXIMUM_FAILED_STATEMENTS} statements`),
    });
    const again = parseAfterWorkerStop(
      3,
      { ...parseRequest, failed_statements: [{ index: 4, reason: "deep" }] },
      crash(4),
    );
    expect("failureJson" in again).toBe(true);
  });

  test("CR-04.8 a parse past the time limit fails with a message", () => {
    expect(parseAfterWorkerStop(3, parseRequest, { kind: "timed-out", workKind: "parse" })).toEqual(
      {
        failureJson: timedOutFailureJson,
      },
    );
    expect(JSON.parse(timedOutFailureJson)).toEqual({
      code: "internal",
      message:
        "The import took too long and was stopped. Try a smaller file, or split it into parts.",
    });
  });
});

describe("import worker reports", () => {
  test("the import worker reports idle once its last parse ends", async () => {
    const { classes } = fakeParserModule(['{"finished":{}}', '{"finished":{}}']);
    const reports: ImportWorkerReport[] = [];
    const hosts = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(classes), messageChannelTurns()),
      reports,
    );
    hosts.connect();
    const steps: ImportParseStep[] = [];
    hosts.coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    hosts.coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await until(() => steps.length === 2);
    expect(reports).toEqual([{ kind: "idle" }]);
    hosts.channel.port1.close();
  });

  test("CR-04.7 a crash goes to the page with the parse and statement, not to the core worker", async () => {
    const { classes } = fakeParserModule([
      { statements: [0, 1, 2], error: new RangeError("Maximum call stack size exceeded") },
    ]);
    const reports: ImportWorkerReport[] = [];
    const hosts = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(classes), messageChannelTurns()),
      reports,
    );
    hosts.connect();
    const steps: ImportParseStep[] = [];
    hosts.coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await until(() => reports.length === 1);
    await settle();
    expect(reports).toEqual([
      {
        kind: "crashed",
        workId: 1,
        statementIndex: 2,
        reason: "it is nested too deeply to read here",
      },
    ]);
    expect(steps).toEqual([]);
    hosts.channel.port1.close();
  });

  test("reports are told apart from the module request", () => {
    expect(isImportWorkerReport({ kind: "slice-starts", workKind: "parse" })).toBe(true);
    expect(isImportWorkerReport({ kind: "idle" })).toBe(true);
    expect(isImportWorkerReport({ kind: "module-wanted" })).toBe(false);
    expect(isImportWorkerReport(null)).toBe(false);
  });
});

describe("the core worker's host after a restart", () => {
  test("CR-04.7 a parse that crashed on a statement is sent to the new import worker without it and finishes there", async () => {
    const crashing = fakeParserModule([
      { statements: [0, 1], error: new RangeError("Maximum call stack size exceeded") },
    ]);
    const reports: ImportWorkerReport[] = [];
    const firstWorker = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(crashing.classes), messageChannelTurns()),
      reports,
    );
    const coreWorkerHost = firstWorker.coreWorkerHost;
    firstWorker.connect();
    const steps: ImportParseStep[] = [];
    const bytes = new TextEncoder().encode("CREATE TABLE a (id int);");
    coreWorkerHost.parse(parseRequest, bytes, (step) => steps.push(step));
    await until(() => reports.length === 1);

    const fresh = fakeParserModule(['{"finished":{"format":"sql"}}']);
    const secondChannel = new MessageChannel();
    serveImportModuleWork(
      secondChannel.port2,
      inWorkerImportModuleHost(() => Promise.resolve(fresh.classes), messageChannelTurns()),
    );
    const crashReport = reports[0] as Extract<ImportWorkerReport, { kind: "crashed" }>;
    coreWorkerHost.connect(secondChannel.port1, crashReport);
    await until(() => steps.length === 1);
    expect(steps).toEqual([{ kind: "finished", parsedJson: '{"format":"sql"}' }]);
    expect(JSON.parse(fresh.made[0]?.parseRequestJson ?? "")).toEqual({
      ...parseRequest,
      failed_statements: [{ index: 1, reason: "it is nested too deeply to read here" }],
    });
    expect(new TextDecoder().decode(fresh.made[0]?.bytes)).toBe("CREATE TABLE a (id int);");
    firstWorker.channel.port1.close();
    secondChannel.port1.close();
  });

  test("CR-04.8 after a time limit restart the waiting parse fails and the next parse runs on the new worker", async () => {
    const stuck = fakeParserModule(['{"working":{"done":1,"total":9}}']);
    const turns = manualTurns();
    const firstWorker = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(stuck.classes), turns.scheduleTurn),
    );
    const coreWorkerHost = firstWorker.coreWorkerHost;
    firstWorker.connect();
    const steps: ImportParseStep[] = [];
    coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await until(() => turns.waitingTurns() === 1);

    const fresh = fakeParserModule(['{"finished":{"format":"sql"}}']);
    const secondChannel = new MessageChannel();
    serveImportModuleWork(
      secondChannel.port2,
      inWorkerImportModuleHost(() => Promise.resolve(fresh.classes), messageChannelTurns()),
    );
    coreWorkerHost.connect(secondChannel.port1, { kind: "timed-out", workKind: "parse" });
    expect(steps).toEqual([{ kind: "failed", failureJson: timedOutFailureJson }]);
    // A step the stopped worker still sends is dropped with its port.
    turns.runNextTurn();
    await settle();
    expect(steps).toHaveLength(1);

    const nextSteps: ImportParseStep[] = [];
    coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => nextSteps.push(step));
    await until(() => nextSteps.length === 1);
    expect(nextSteps).toEqual([{ kind: "finished", parsedJson: '{"format":"sql"}' }]);
    expect(fresh.made).toHaveLength(1);
    firstWorker.channel.port1.close();
    secondChannel.port1.close();
  });
});

describe("exports in the import worker", () => {
  test("EX-03.1 an export is written in one turn of its own from the document's bytes", async () => {
    const { classes, exportsWritten, exportAnswers, freedAnswers } = fakeParserModule([]);
    exportAnswers.push(writtenExport());
    const turns = manualTurns();
    const announced: string[] = [];
    const host = inWorkerImportModuleHost(
      () => Promise.resolve(classes),
      turns.scheduleTurn,
      (workKind) => announced.push(workKind),
    );
    const answers: (ExportAnswer | ImportModuleCrash)[] = [];
    host.writeExport(exportRequest, documentBytes, (answer) => answers.push(answer));
    await settle();
    expect(exportsWritten).toEqual([]);
    turns.runNextTurn();
    expect(exportsWritten).toEqual([{ request: exportRequest, documentText: '{"name":"Shop"}' }]);
    expect(answers).toEqual([{ kind: "written", ...writtenExport() }]);
    expect(announced).toEqual(["export"]);
    expect(freedAnswers()).toBe(1);
  });

  test("an export asked for during a parse is written between its slices, and the parse goes on", async () => {
    const { classes, exportAnswers } = fakeParserModule([
      '{"working":{"done":1,"total":2}}',
      '{"finished":{"format":"sql"}}',
    ]);
    exportAnswers.push(writtenExport());
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn);
    const ended: string[] = [];
    host.parse(parseRequest, new Uint8Array(), (step) => ended.push(`parse ${step.kind}`));
    host.writeExport(exportRequest, documentBytes, (answer) => ended.push(`export ${answer.kind}`));
    await settle();
    while (turns.waitingTurns() > 0) {
      turns.runNextTurn();
    }
    expect(ended).toEqual(["parse working", "export written", "parse finished"]);
  });

  test("a parse and an export do not wait for each other's module", async () => {
    const waitingFor = { import: "export", export: "import" } as const;
    for (const heldModule of ["import", "export"] as const) {
      const { classes, exportAnswers } = fakeParserModule(['{"finished":{"format":"sql"}}']);
      exportAnswers.push(writtenExport());
      let releaseModule: () => void = () => {};
      const moduleReleased = new Promise<void>((resolve) => {
        releaseModule = resolve;
      });
      const host = inWorkerImportModuleHost(async (moduleName: string) => {
        if (moduleName === heldModule) {
          await moduleReleased;
        }
        return classes;
      }, messageChannelTurns());
      const ended: string[] = [];
      const finished = Promise.all([
        new Promise<void>((resolve) => {
          host.parse(parseRequest, new Uint8Array(), () => {
            ended.push("import");
            resolve();
          });
        }),
        new Promise<void>((resolve) => {
          host.writeExport(exportRequest, documentBytes, () => {
            ended.push("export");
            resolve();
          });
        }),
      ]);
      await expect.poll(() => ended).toEqual([waitingFor[heldModule]]);
      releaseModule();
      await finished;
      expect(ended).toEqual([waitingFor[heldModule], heldModule]);
    }
  });

  test("the module's failure is the export's, as JSON text", async () => {
    const { classes, exportAnswers, freedAnswers } = fakeParserModule([]);
    const unsupported = '{"code":"unsupported","message":"Not for this database"}';
    exportAnswers.push({ failureJson: unsupported });
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn);
    const answers: (ExportAnswer | ImportModuleCrash)[] = [];
    host.writeExport(exportRequest, documentBytes, (answer) => answers.push(answer));
    await settle();
    turns.runNextTurn();
    expect(answers).toEqual([{ kind: "failed", failureJson: unsupported }]);
    expect(freedAnswers()).toBe(1);
  });

  test("a module that cannot load fails the export with words for an export, and loads again next time", async () => {
    const { classes, exportAnswers } = fakeParserModule([]);
    exportAnswers.push(writtenExport());
    const turns = manualTurns();
    let loads = 0;
    const host = inWorkerImportModuleHost(() => {
      loads += 1;
      return loads === 1
        ? Promise.reject<typeof classes>(new Error("offline"))
        : Promise.resolve(classes);
    }, turns.scheduleTurn);
    const answers: (ExportAnswer | ImportModuleCrash)[] = [];
    host.writeExport(exportRequest, documentBytes, (answer) => answers.push(answer));
    await settle();
    expect(JSON.parse((answers[0] as { failureJson: string }).failureJson)).toEqual({
      code: "internal",
      message: exportLoadFailureMessage,
    });
    host.writeExport(exportRequest, documentBytes, (answer) => answers.push(answer));
    await settle();
    turns.runNextTurn();
    expect(answers.at(-1)).toMatchObject({ kind: "written" });
  });

  test("an export that crashes the module ends with a crash, and one stopped before its turn is never written", async () => {
    const { classes, exportsWritten, exportAnswers } = fakeParserModule([]);
    exportAnswers.push(new Error("unreachable executed"));
    const turns = manualTurns();
    const host = inWorkerImportModuleHost(() => Promise.resolve(classes), turns.scheduleTurn);
    const answers: (ExportAnswer | ImportModuleCrash)[] = [];
    const stopped = host.writeExport(exportRequest, documentBytes, (answer) =>
      answers.push(answer),
    );
    await settle();
    stopped.stop();
    turns.runNextTurn();
    expect(exportsWritten).toEqual([]);
    host.writeExport(exportRequest, documentBytes, (answer) => answers.push(answer));
    await settle();
    turns.runNextTurn();
    expect(answers).toEqual([
      { kind: "crashed", statementIndex: null, reason: "the writer stopped: unreachable executed" },
    ]);
  });
});

describe("exports from the core worker", () => {
  test("EX-03.1 an export goes to the import worker, its bytes come back and the worker reports idle", async () => {
    const { classes, exportsWritten, exportAnswers } = fakeParserModule([]);
    exportAnswers.push(writtenExport());
    const reports: ImportWorkerReport[] = [];
    const hosts = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(classes), messageChannelTurns()),
      reports,
    );
    const answers: ExportAnswer[] = [];
    hosts.coreWorkerHost.writeExport(exportRequest, documentBytes, (answer) =>
      answers.push(answer),
    );
    hosts.connect();
    await until(() => answers.length === 1);
    expect(answers).toEqual([{ kind: "written", ...writtenExport() }]);
    expect(exportsWritten[0]?.request).toEqual(exportRequest);
    // The bytes are copied to the import worker: the host keeps them to send the export again.
    expect(documentBytes.byteLength).toBe(15);
    expect(reports).toEqual([{ kind: "idle" }]);
    hosts.channel.port1.close();
  });

  test("a stopped export reports nothing", async () => {
    const { classes, exportAnswers } = fakeParserModule([]);
    exportAnswers.push(writtenExport(), writtenExport());
    const hosts = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(classes), messageChannelTurns()),
    );
    hosts.connect();
    const stoppedAnswers: ExportAnswer[] = [];
    const answers: ExportAnswer[] = [];
    hosts.coreWorkerHost
      .writeExport(exportRequest, documentBytes, (answer) => stoppedAnswers.push(answer))
      .stop();
    hosts.coreWorkerHost.writeExport(exportRequest, documentBytes, (answer) =>
      answers.push(answer),
    );
    await until(() => answers.length === 1);
    expect(stoppedAnswers).toEqual([]);
    hosts.channel.port1.close();
  });

  test("an export fails when it stopped the worker itself, and is sent again when other work did", () => {
    const crash = { kind: "crashed" as const, workId: 3, statementIndex: null, reason: "it broke" };
    expect(JSON.parse(exportFailureAfterWorkerStop(3, crash) ?? "")).toEqual({
      code: "internal",
      message: "The export stopped while writing this diagram (it broke).",
    });
    expect(exportFailureAfterWorkerStop(4, crash)).toBeNull();
    expect(exportFailureAfterWorkerStop(3, { kind: "timed-out", workKind: "export" })).toBe(
      exportTimedOutFailureJson,
    );
    expect(exportFailureAfterWorkerStop(3, { kind: "timed-out", workKind: "parse" })).toBeNull();
  });

  test("an export that ran too long never ends a parse: the parse is sent again", () => {
    expect(
      parseAfterWorkerStop(3, parseRequest, { kind: "timed-out", workKind: "export" }),
    ).toEqual({ resend: parseRequest });
  });

  test("after an export crashed the worker it fails, and the parse beside it finishes on the new worker", async () => {
    const crashing = fakeParserModule([]);
    crashing.exportAnswers.push(new Error("unreachable executed"));
    const reports: ImportWorkerReport[] = [];
    const turns = manualTurns();
    const firstWorker = connectedHosts(
      inWorkerImportModuleHost(() => Promise.resolve(crashing.classes), turns.scheduleTurn),
      reports,
    );
    const coreWorkerHost = firstWorker.coreWorkerHost;
    firstWorker.connect();
    const steps: ImportParseStep[] = [];
    const answers: ExportAnswer[] = [];
    coreWorkerHost.writeExport(exportRequest, documentBytes, (answer) => answers.push(answer));
    coreWorkerHost.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await until(() => turns.waitingTurns() === 2);
    turns.runNextTurn();
    await until(() => reports.length === 1);

    const fresh = fakeParserModule(['{"finished":{"format":"sql"}}']);
    const secondChannel = new MessageChannel();
    serveImportModuleWork(
      secondChannel.port2,
      inWorkerImportModuleHost(() => Promise.resolve(fresh.classes), messageChannelTurns()),
    );
    const crashReport = reports[0] as Extract<ImportWorkerReport, { kind: "crashed" }>;
    coreWorkerHost.connect(secondChannel.port1, crashReport);
    await until(() => steps.length === 1);
    expect(steps).toEqual([{ kind: "finished", parsedJson: '{"format":"sql"}' }]);
    expect(answers).toHaveLength(1);
    expect(answers[0]).toMatchObject({ kind: "failed" });
    expect(fresh.exportsWritten).toEqual([]);
    firstWorker.channel.port1.close();
    secondChannel.port1.close();
  });
});
