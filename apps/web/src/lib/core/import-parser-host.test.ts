// The hosts that run `import.wasm` (D1, D16 of the rust-core-wasm plan), on a fake parser module:
// in the import worker one slice per turn, the steps it reports, stopping and failures; from the
// core worker by messages over a real MessagePort, waiting for the module (CR-04.6).
import { describe, expect, test } from "vitest";

import {
  importParseStepFrom,
  importWorkerParserHost,
  inWorkerImportParserHost,
  isImportWorkerConnection,
  messageChannelTurns,
  serveImportParses,
  type ImportParseRequest,
  type ImportParseStep,
  type WasmImportParserConstructor,
} from "./import-parser-host";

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

/** A parser module whose parsers return these `advance` texts in order. */
function fakeParserModule(advanceTexts: (string | Error)[]) {
  const made: {
    parseRequestJson: string;
    bytes: Uint8Array;
    advances: number;
    isFreed: boolean;
  }[] = [];
  const Parser = class {
    readonly record;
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
      return next;
    }
    free(): void {
      this.record.isFreed = true;
    }
  } satisfies WasmImportParserConstructor;
  return { Parser, made };
}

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

describe("in-worker import parser host", () => {
  test("loads the module once, advances one slice per turn and ends with the finished step", async () => {
    const { Parser, made } = fakeParserModule([
      '{"working":{"done":1,"total":3}}',
      '{"working":{"done":2,"total":3}}',
      '{"finished":{"format":"sql"}}',
    ]);
    let loads = 0;
    const turns = manualTurns();
    const host = inWorkerImportParserHost(() => {
      loads += 1;
      return Promise.resolve(Parser);
    }, turns.scheduleTurn);
    const steps: ImportParseStep[] = [];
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
    const { Parser, made } = fakeParserModule([
      '{"working":{"done":1,"total":3}}',
      '{"working":{"done":2,"total":3}}',
    ]);
    const turns = manualTurns();
    const host = inWorkerImportParserHost(() => Promise.resolve(Parser), turns.scheduleTurn);
    const steps: ImportParseStep[] = [];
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
    const { Parser, made } = fakeParserModule([]);
    const turns = manualTurns();
    const host = inWorkerImportParserHost(() => Promise.resolve(Parser), turns.scheduleTurn);
    host.parse(parseRequest, new Uint8Array(), () => {}).stop();
    await settle();
    expect(made).toHaveLength(0);
  });

  test("a module that fails to load fails the parse as internal and loads again next time", async () => {
    const { Parser } = fakeParserModule(['{"finished":{}}']);
    const turns = manualTurns();
    let loads = 0;
    const host = inWorkerImportParserHost(() => {
      loads += 1;
      return loads === 1 ? Promise.reject(new Error("offline")) : Promise.resolve(Parser);
    }, turns.scheduleTurn);
    const steps: ImportParseStep[] = [];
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

  test("a parse that traps fails as internal with the error and frees its parser", async () => {
    const { Parser, made } = fakeParserModule([new Error("unreachable executed")]);
    const turns = manualTurns();
    const host = inWorkerImportParserHost(() => Promise.resolve(Parser), turns.scheduleTurn);
    const steps: ImportParseStep[] = [];
    host.parse(parseRequest, new Uint8Array(), (step) => steps.push(step));
    await settle();
    turns.runNextTurn();
    expect(JSON.parse((steps[0] as { failureJson: string }).failureJson)).toEqual({
      code: "internal",
      message: "The import module stopped: unreachable executed",
    });
    expect(made[0]?.isFreed).toBe(true);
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
function connectedHosts(importHost: ReturnType<typeof inWorkerImportParserHost>) {
  const channel = new MessageChannel();
  const coreWorkerHost = importWorkerParserHost();
  serveImportParses(channel.port2, importHost);
  return { coreWorkerHost, connect: () => coreWorkerHost.connect(channel.port1), channel };
}

/** Waits until `condition` holds, a few event loop turns at a time. */
async function until(condition: () => boolean) {
  for (let turn = 0; turn < 200 && !condition(); turn += 1) {
    await settle();
  }
  expect(condition()).toBe(true);
}

describe("import worker parser host", () => {
  test("CR-04.6 a parse sent before the module is ready waits for the one load, then succeeds", async () => {
    const { Parser, made } = fakeParserModule([
      '{"working":{"done":1,"total":2}}',
      '{"finished":{"format":"sql"}}',
    ]);
    const moduleLoad = heldModuleLoad(Parser);
    const hosts = connectedHosts(inWorkerImportParserHost(moduleLoad.load, messageChannelTurns()));
    hosts.connect();
    const steps: ImportParseStep[] = [];
    const secondSteps: ImportParseStep[] = [];
    const bytes = new TextEncoder().encode("CREATE TABLE users (id int);");

    hosts.coreWorkerHost.parse(parseRequest, bytes, (step) => steps.push(step));
    hosts.coreWorkerHost.parse({ ...parseRequest, job_id: "job-2" }, new Uint8Array(), (step) =>
      secondSteps.push(step),
    );
    // The bytes move to the import worker, not copied.
    expect(bytes.byteLength).toBe(0);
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
    const { Parser, made } = fakeParserModule(['{"finished":{}}']);
    const moduleLoad = heldModuleLoad(Parser);
    const hosts = connectedHosts(inWorkerImportParserHost(moduleLoad.load, messageChannelTurns()));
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
    const { Parser } = fakeParserModule(['{"finished":{"format":"sql"}}']);
    const hosts = connectedHosts(
      inWorkerImportParserHost(() => Promise.resolve(Parser), messageChannelTurns()),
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
    const { Parser, made } = fakeParserModule([
      '{"working":{"done":1,"total":3}}',
      '{"working":{"done":2,"total":3}}',
    ]);
    const turns = manualTurns();
    const hosts = connectedHosts(
      inWorkerImportParserHost(() => Promise.resolve(Parser), turns.scheduleTurn),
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
