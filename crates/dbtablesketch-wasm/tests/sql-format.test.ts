// `sql.format` across the built modules (TL-01): `core.wasm` checks it and hands it out,
// `import.wasm` formats it and `core.wasm` answers. Every case of the shared fixtures and every SQL
// file of the importer; the time a 1 MB dump takes is printed.
//
//     bun scripts/build-wasm.ts
//     bun test crates/dbtablesketch-wasm/tests/sql-format.test.ts
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

type SqlFormatAnswer = { text: string; failureJson: string | undefined; free(): void };
type OutgoingMessages = { messagesJson: string };
type WasmCore = {
  handleMessage(messageJson: string, bytes: Uint8Array, byteLengths: Uint32Array): OutgoingMessages;
  hasPendingWork(): boolean;
  runPendingWork(): OutgoingMessages;
  takeSqlFormatRequest(): string | undefined;
  deliverSqlFormatResult(jobId: string, text: string): boolean;
  deliverSqlFormatFailure(jobId: string, failureJson: string): boolean;
};
type ModuleGlue = { initSync(options: { module: Uint8Array }): unknown };
type CoreModuleGlue = ModuleGlue & { WasmCore: new (appVersion: string) => WasmCore };
type ImportModuleGlue = ModuleGlue & {
  WasmSqlFormatter: { format(requestJson: string): SqlFormatAnswer };
};
type Answer = {
  id?: number;
  ok?: boolean;
  result?: { text: string };
  error?: { code: string; message: string };
};

const repositoryRoot = resolve(import.meta.dir, "..", "..", "..");
const modulesFolder = resolve(
  repositoryRoot,
  process.env.DBTABLESKETCH_WASM_MODULES ?? join("target", "wasm-modules"),
);

async function loadModule<Glue extends ModuleGlue>(moduleName: string): Promise<Glue> {
  const glue = (await import(join(modulesFolder, moduleName, `${moduleName}.js`))) as Glue;
  glue.initSync({ module: readFileSync(join(modulesFolder, moduleName, `${moduleName}_bg.wasm`)) });
  return glue;
}

const { WasmCore } = await loadModule<CoreModuleGlue>("core");
const { WasmSqlFormatter } = await loadModule<ImportModuleGlue>("import");

function sendSqlFormat(core: WasmCore, payload: Record<string, unknown>): Answer[] {
  const message = JSON.stringify({ v: 1, id: 1, type: "sql.format", payload });
  const outgoing = core.handleMessage(message, new Uint8Array(), new Uint32Array());
  return JSON.parse(outgoing.messagesJson) as Answer[];
}

/** Formats through both modules and gives the request's answer. */
function answerOf(payload: Record<string, unknown>): Answer {
  const core = new WasmCore("0.0.0");
  const messages = sendSqlFormat(core, payload);
  const requestJson = core.takeSqlFormatRequest();
  if (requestJson !== undefined) {
    expect(core.hasPendingWork()).toBe(false);
    const { job_id: jobId } = JSON.parse(requestJson) as { job_id: string };
    const answer = WasmSqlFormatter.format(requestJson);
    if (answer.failureJson === undefined) {
      expect(core.deliverSqlFormatResult(jobId, answer.text)).toBe(true);
    } else {
      expect(core.deliverSqlFormatFailure(jobId, answer.failureJson)).toBe(true);
    }
    messages.push(...(JSON.parse(core.runPendingWork().messagesJson) as Answer[]));
  }
  const response = messages.find((message) => message.id === 1);
  if (!response) {
    throw new Error(`No answer: ${JSON.stringify(messages)}`);
  }
  return response;
}

const withoutSpace = (text: string) => text.replaceAll(/\s/gu, "");

const casesFolder = join(repositoryRoot, "packages/core-protocol/fixtures/sql-format");
const cases = JSON.parse(readFileSync(join(casesFolder, "cases.json"), "utf8")) as {
  name: string;
  criterion: string;
  dialect: string;
  input: string;
  options: Record<string, unknown>;
}[];

test("TL-01.2 TL-01.3 every case comes out of the modules byte for byte", () => {
  for (const { name, dialect, input, options } of cases) {
    const text = readFileSync(join(casesFolder, input), "utf8");
    const expected = readFileSync(join(casesFolder, `${name}.sql`), "utf8");
    expect(answerOf({ text, dialect, options }).result?.text, name).toBe(expected);
  }
});

const dumpsFolder = join(repositoryRoot, "apps/web/src/lib/core/ts-core/import/sql/fixtures");
const dumps: [path: string, dialect: string][] = [
  ["real-dumps/sakila/mysql.sql", "mysql"],
  ["real-dumps/chinook/mysql.sql", "mysql"],
  ["real-dumps/mediawiki/mysql.sql", "mysql"],
  ["real-dumps/pagila/postgresql.sql", "postgresql"],
  ["real-dumps/chinook/postgresql.sql", "postgresql"],
  ["real-dumps/adventureworks/postgresql.sql", "postgresql"],
  ["mariadb-dump/library.sql", "mariadb"],
  ["sqlite-schema/library.sql", "sqlite"],
  ["sqlserver-scripts/generate-scripts.sql", "sqlserver"],
];

test("TL-01.4 the dumps keep every character but white space, and format the same twice", () => {
  for (const [path, dialect] of dumps) {
    const text = readFileSync(join(dumpsFolder, path), "utf8");
    const formatted = answerOf({ text, dialect }).result?.text ?? "";
    expect(withoutSpace(formatted) === withoutSpace(text), path).toBe(true);
    expect(answerOf({ text: formatted, dialect }).result?.text === formatted, path).toBe(true);
  }
});

test("TL-01.5 core.wasm refuses a wrong option and a text over the limit itself, import.wasm one it cannot read", () => {
  const core = new WasmCore("0.0.0");
  const wrongOption = { text: "", dialect: "mysql", options: { width: "wide" } };
  expect(sendSqlFormat(core, wrongOption)[0]?.error?.code).toBe("invalid_request");
  const tooLarge = { text: "x".repeat(10 * 1024 * 1024 + 1), dialect: "mysql" };
  expect(sendSqlFormat(core, tooLarge)[0]?.error?.code).toBe("too_large");
  expect(core.takeSqlFormatRequest()).toBeUndefined();
  expect(answerOf({ text: "select /* one", dialect: "mysql" }).error).toMatchObject({
    code: "parse_error",
    message: "Line 1, column 8: This comment is not closed",
  });
});

test("a dump of 1 MB is formatted in time, and brackets 200,000 deep are no crash", () => {
  const dump = readFileSync(join(dumpsFolder, "real-dumps/pagila/postgresql.sql"), "utf8");
  const text = dump.repeat(Math.ceil((1024 * 1024) / dump.length));
  const started = performance.now();
  expect(answerOf({ text, dialect: "postgresql" }).ok).toBe(true);
  const milliseconds = performance.now() - started;
  console.log(`${text.length} characters formatted in ${Math.round(milliseconds)} ms`);
  expect(milliseconds).toBeLessThan(5000);
  const brackets = "(".repeat(200_000) + ")".repeat(200_000);
  const formatted = answerOf({ text: brackets, dialect: "mysql" }).result?.text ?? "";
  expect(withoutSpace(formatted) === brackets).toBe(true);
});
