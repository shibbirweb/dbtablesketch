// SQL to format in the import worker (TL-01), on a fake module: one call in a turn of its own, its
// answer or failure, a module that does not load, and what a crash or the time limit leaves
// behind. The formatter itself is tested in the core and in sql-format-fixtures.test.ts.
import { describe, expect, test } from "vitest";

import {
  importWorkerHost,
  inWorkerImportModuleHost,
  messageChannelTurns,
  parseAfterWorkerStop,
  serveImportModuleWork,
  sqlFormatFailureAfterWorkerStop,
  sqlFormatLoadFailureMessage,
  sqlFormatTimedOutFailureJson,
  type ImportModuleClasses,
  type ImportModuleCrash,
  type ImportModuleSqlFormatRequest,
  type ImportWorkerReport,
  type LoadImportModule,
  type SqlFormatAnswer,
  type WasmSqlFormatAnswer,
} from "./import-module-host";

const sqlFormatRequest: ImportModuleSqlFormatRequest = {
  job_id: "job-3",
  request_id: 8,
  text: "select 1",
  dialect: "mysql",
  options: { indent: "4" },
};

/** An `import.wasm` whose formatter gives these answers in order; an Error is thrown. */
function fakeFormatterModule(answers: (Partial<WasmSqlFormatAnswer> | Error)[]) {
  const formatted: ImportModuleSqlFormatRequest[] = [];
  let freedAnswers = 0;
  const classes: ImportModuleClasses = {
    WasmImportParser: class {
      advance(): string {
        throw new Error("no parse runs here");
      }
      watchStatements(): void {}
      free(): void {}
    },
    WasmSqlFormatter: {
      format(requestJson) {
        formatted.push(JSON.parse(requestJson) as ImportModuleSqlFormatRequest);
        const next = answers.shift() ?? new Error("no more answers");
        if (next instanceof Error) {
          throw next;
        }
        return {
          text: "",
          failureJson: undefined,
          ...next,
          free() {
            freedAnswers += 1;
          },
        };
      },
    },
  };
  const load = (() => Promise.resolve(classes)) as unknown as LoadImportModule;
  return { load, formatted, freedAnswers: () => freedAnswers };
}

/** Formats once on a host of its own and gives the answer. */
function answerFrom(load: LoadImportModule): Promise<SqlFormatAnswer | ImportModuleCrash> {
  const host = inWorkerImportModuleHost(load, messageChannelTurns());
  return new Promise((resolve) => {
    host.formatSql(sqlFormatRequest, resolve);
  });
}

describe("SQL to format in the import worker", () => {
  test("TL-01.2 the import module formats the request in one announced turn", async () => {
    const { load, formatted, freedAnswers } = fakeFormatterModule([{ text: "select\n  1\n" }]);
    const loadedModules: string[] = [];
    const announced: string[] = [];
    const waitingRuns: (() => void)[] = [];
    const loadAndCount = ((moduleName: "import") => {
      loadedModules.push(moduleName);
      return load(moduleName);
    }) as LoadImportModule;
    const host = inWorkerImportModuleHost(
      loadAndCount,
      (run) => waitingRuns.push(run),
      (workKind) => announced.push(workKind),
    );
    const answers: unknown[] = [];
    host.formatSql(sqlFormatRequest, (answer) => answers.push(answer));
    await expect.poll(() => waitingRuns.length).toBe(1);
    expect(formatted).toEqual([]);
    waitingRuns.shift()?.();
    expect(formatted).toEqual([sqlFormatRequest]);
    expect(answers).toEqual([{ kind: "formatted", text: "select\n  1\n" }]);
    expect(announced).toEqual(["sql-format"]);
    expect(loadedModules).toEqual(["import"]);
    expect(freedAnswers()).toBe(1);

    host.formatSql(sqlFormatRequest, (answer) => answers.push(answer)).stop();
    await new Promise((resolve) => setTimeout(resolve, 0));
    waitingRuns.shift()?.();
    expect(formatted).toHaveLength(1);
    expect(answers).toHaveLength(1);
  });

  test("TL-01.5 the module's failure is the answer, as JSON text", async () => {
    const failureJson = '{"code":"parse_error","message":"Line 1, column 8: not closed"}';
    const { load, freedAnswers } = fakeFormatterModule([{ failureJson }]);
    expect(await answerFrom(load)).toEqual({ kind: "failed", failureJson });
    expect(freedAnswers()).toBe(1);
  });

  test("a module that does not load fails it with words for SQL", async () => {
    const load = (() => Promise.reject(new Error("offline"))) as unknown as LoadImportModule;
    const answer = (await answerFrom(load)) as { failureJson: string };
    expect(JSON.parse(answer.failureJson)).toEqual({
      code: "internal",
      message: sqlFormatLoadFailureMessage,
    });
  });

  test("a formatter that crashes ends with a crash", async () => {
    const { load } = fakeFormatterModule([new Error("unreachable executed")]);
    expect(await answerFrom(load)).toEqual({
      kind: "crashed",
      statementIndex: null,
      reason: "the formatter stopped: unreachable executed",
    });
  });
});

describe("SQL to format from the core worker", () => {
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

  test("TL-01.2 it goes to the import worker, its text comes back and the worker reports idle; a stopped one reports nothing", async () => {
    const { load } = fakeFormatterModule([{ text: "one" }, { text: "one" }]);
    const { port, reports } = importWorkerWith(load);
    const host = importWorkerHost();
    host.connect(port);
    const stoppedAnswers: SqlFormatAnswer[] = [];
    const answers: SqlFormatAnswer[] = [];
    host.formatSql(sqlFormatRequest, (answer) => stoppedAnswers.push(answer)).stop();
    host.formatSql(sqlFormatRequest, (answer) => answers.push(answer));
    await expect.poll(() => answers).toEqual([{ kind: "formatted", text: "one" }]);
    expect(stoppedAnswers).toEqual([]);
    await expect.poll(() => reports.at(-1)).toEqual({ kind: "idle" });
    port.close();
  });

  test("it fails when it stopped the worker itself, and is sent again when other work did", async () => {
    const crash = { kind: "crashed" as const, workId: 3, statementIndex: null, reason: "it broke" };
    expect(JSON.parse(sqlFormatFailureAfterWorkerStop(3, crash) ?? "")).toEqual({
      code: "internal",
      message: "This SQL could not be formatted (it broke).",
    });
    expect(sqlFormatFailureAfterWorkerStop(4, crash)).toBeNull();
    const timedOut = { kind: "timed-out" as const, workKind: "sql-format" as const };
    expect(sqlFormatFailureAfterWorkerStop(3, timedOut)).toBe(sqlFormatTimedOutFailureJson);
    expect(sqlFormatFailureAfterWorkerStop(3, { kind: "timed-out", workKind: "parse" })).toBeNull();
    // A formatting that ran too long never ends a parse.
    const parseRequest = {
      job_id: "job-1",
      request_id: 1,
      format: "sql",
      dialect: null,
      diagram_dialect: null,
    };
    expect(parseAfterWorkerStop(1, parseRequest, timedOut)).toEqual({ resend: parseRequest });

    const host = importWorkerHost();
    const stuck = new MessageChannel();
    host.connect(stuck.port1);
    const answers: SqlFormatAnswer[] = [];
    host.formatSql(sqlFormatRequest, (answer) => answers.push(answer));
    const fresh = importWorkerWith(fakeFormatterModule([{ text: "again" }]).load);
    host.connect(fresh.port, { kind: "timed-out", workKind: "export" });
    await expect.poll(() => answers).toEqual([{ kind: "formatted", text: "again" }]);
    host.formatSql(sqlFormatRequest, (answer) => answers.push(answer));
    host.connect(new MessageChannel().port1, timedOut);
    expect(answers.at(-1)).toEqual({ kind: "failed", failureJson: sqlFormatTimedOutFailureJson });
    stuck.port1.close();
    fresh.port.close();
  });
});
