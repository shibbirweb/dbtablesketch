// The host that runs `import.wasm` in the core worker (D1 of the rust-core-wasm plan), on a fake
// parser module: one slice per turn, the steps it reports, stopping and failures.
import { describe, expect, test } from "vitest";

import {
  importParseStepFrom,
  inWorkerImportParserHost,
  messageChannelTurns,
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
