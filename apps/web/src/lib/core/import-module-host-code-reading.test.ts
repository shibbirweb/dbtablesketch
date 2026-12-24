// The DBML text of code mode in the import worker, on a fake module: one reader for the worker's
// life, one call in a turn of its own, its answer or failure, a module that does not load, and what
// a crash or the time limit leaves behind. The reader itself is tested in the core and, with the
// real modules, in code-mode-worker.test.ts.
import { describe, expect, test } from "vitest";

import {
  codeReadingFailureAfterWorkerStop,
  codeReadingTimedOutFailureJson,
  dbmlLoadFailureMessage,
  importWorkerHost,
  inWorkerImportModuleHost,
  messageChannelTurns,
  serveImportModuleWork,
  type CodeReadingAnswer,
  type ImportModuleCodeReading,
  type ImportModuleCrash,
  type ImportWorkerReport,
  type LoadImportModule,
} from "./import-module-host";

const codeReading: ImportModuleCodeReading = {
  readingId: 4,
  requestJson: '{"reading_id":4}',
  text: "Table a {}",
  schemaJson: undefined,
};

/** A `dbml.wasm` whose readers give these answers in order; an Error is thrown. */
function fakeReaderModule(answers: (string | Error)[]) {
  const calls: unknown[][] = [];
  let readerCount = 0;
  let tidyCount = 0;
  const classes = {
    WasmCodeReader: class {
      constructor() {
        readerCount += 1;
      }
      read(...values: unknown[]) {
        calls.push(values);
        const next = answers.shift() ?? new Error("no more answers");
        if (next instanceof Error) {
          throw next;
        }
        return next;
      }
      tidy() {
        tidyCount += 1;
      }
    },
  };
  const loadedModules: string[] = [];
  const load = ((moduleName: string) => {
    loadedModules.push(moduleName);
    return Promise.resolve(classes);
  }) as unknown as LoadImportModule;
  return { load, calls, loadedModules, readerCount: () => readerCount, tidyCount: () => tidyCount };
}

/** Reads once on a host of its own and gives the answer. */
function answerFrom(load: LoadImportModule): Promise<CodeReadingAnswer | ImportModuleCrash> {
  const host = inWorkerImportModuleHost(load, messageChannelTurns());
  return new Promise((resolve) => {
    host.readCode(codeReading, resolve);
  });
}

describe("the text of code mode in the import worker", () => {
  test("CM-03.5 one reader reads every text, each in one announced turn", async () => {
    const { load, calls, loadedModules, readerCount, tidyCount } = fakeReaderModule([
      '"needs_schema"',
      '{"read":{}}',
    ]);
    const announced: string[] = [];
    const host = inWorkerImportModuleHost(load, messageChannelTurns(), (workKind) =>
      announced.push(workKind),
    );
    const answers: unknown[] = [];
    host.readCode(codeReading, (answer) => answers.push(answer));
    host.readCode({ ...codeReading, schemaJson: "{}" }, (answer) => answers.push(answer));
    host.readCode(codeReading, (answer) => answers.push(answer)).stop();
    await expect
      .poll(() => answers)
      .toEqual([
        { kind: "read", answerJson: '"needs_schema"' },
        { kind: "read", answerJson: '{"read":{}}' },
      ]);
    expect(calls).toEqual([
      ['{"reading_id":4}', "Table a {}", undefined],
      ['{"reading_id":4}', "Table a {}", "{}"],
    ]);
    expect(announced).toEqual(["code-reading", "code-reading"]);
    expect(loadedModules).toEqual(["dbml"]);
    expect(readerCount()).toBe(1);
    expect(tidyCount()).toBe(2);
  });

  test("a failure, a module that does not load and a crash end it, each with its words", async () => {
    const failed = fakeReaderModule(['{"failed":{"code":"internal","message":"Bad"}}']);
    expect(await answerFrom(failed.load)).toEqual({
      kind: "failed",
      failureJson: '{"code":"internal","message":"Bad"}',
    });
    const offline = (() => Promise.reject(new Error("offline"))) as unknown as LoadImportModule;
    const answer = (await answerFrom(offline)) as { failureJson: string };
    expect(JSON.parse(answer.failureJson)).toEqual({
      code: "internal",
      message: dbmlLoadFailureMessage,
    });
    const crashing = fakeReaderModule([new RangeError("Maximum call stack size exceeded")]);
    expect(await answerFrom(crashing.load)).toEqual({
      kind: "crashed",
      statementIndex: null,
      reason: "it is nested too deeply or needs more memory than there is",
    });
  });
});

describe("the text of code mode from the core worker", () => {
  /** An import worker's side with this module, and the port to it. */
  function importWorkerWith(load: LoadImportModule) {
    const reports: ImportWorkerReport[] = [];
    const channel = new MessageChannel();
    serveImportModuleWork(
      channel.port2,
      inWorkerImportModuleHost(load, messageChannelTurns()),
      (report) => reports.push(report),
    );
    return { port: channel.port1, reports };
  }

  test("CM-03.5 it goes to the import worker, its answer comes back and the worker reports idle", async () => {
    const { port, reports } = importWorkerWith(fakeReaderModule(['{"read":{}}']).load);
    const host = importWorkerHost();
    host.connect(port);
    const answers: CodeReadingAnswer[] = [];
    host.readCode(codeReading, (answer) => answers.push(answer));
    await expect.poll(() => answers).toEqual([{ kind: "read", answerJson: '{"read":{}}' }]);
    await expect.poll(() => reports.at(-1)).toEqual({ kind: "idle" });
    port.close();
  });

  test("it fails when it stopped the worker itself, and is sent again when other work did", async () => {
    const crash = { kind: "crashed" as const, workId: 3, statementIndex: null, reason: "it broke" };
    expect(JSON.parse(codeReadingFailureAfterWorkerStop(3, crash) ?? "")).toEqual({
      code: "internal",
      message: "This code could not be read (it broke). It is kept; the diagram stays as it was.",
    });
    expect(codeReadingFailureAfterWorkerStop(4, crash)).toBeNull();

    const host = importWorkerHost();
    const stuck = new MessageChannel();
    host.connect(stuck.port1);
    const answers: CodeReadingAnswer[] = [];
    host.readCode(codeReading, (answer) => answers.push(answer));
    const fresh = importWorkerWith(fakeReaderModule(['"needs_schema"']).load);
    host.connect(fresh.port, { kind: "timed-out", workKind: "parse" });
    await expect.poll(() => answers).toEqual([{ kind: "read", answerJson: '"needs_schema"' }]);
    host.readCode(codeReading, (answer) => answers.push(answer));
    host.connect(new MessageChannel().port1, { kind: "timed-out", workKind: "code-reading" });
    expect(answers.at(-1)).toEqual({
      kind: "failed",
      failureJson: codeReadingTimedOutFailureJson,
    });
    stuck.port1.close();
    fresh.port.close();
  });
});
