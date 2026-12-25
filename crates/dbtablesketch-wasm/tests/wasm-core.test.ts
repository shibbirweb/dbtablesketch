// The WebAssembly modules built by `scripts/build-wasm.ts` (CR-04.1), loaded through their
// generated `--target web` glue: `core` answers every request and keeps the import sessions, and
// `import` exports only the parser (D1 of the rust-core-wasm plan, D11), so an import runs across
// both: `core` hands out a parse request, `import` parses the bytes, `core` takes its steps. A
// export of any other format than our own file and DBML goes the same way through `export`, which
// exports only the export writer.
//
//     bun scripts/build-wasm.ts
//     bun test crates/dbtablesketch-wasm/tests/
//
// DBTABLESKETCH_WASM_MODULES names another output folder (`bun scripts/build-wasm.ts --out`).
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import type { ExportedFile } from "../../../apps/web/src/lib/core/ts-core/export/exporter";
import { zipOf } from "../../../apps/web/src/lib/core/ts-core/export/zip-file";
import { coreWrittenFormats } from "../../../apps/web/src/lib/features/import-export/editor-written-formats";
import { exportFormats } from "../../../apps/web/src/lib/features/import-export/export-formats";

/** What the tests use of a module's generated glue (`<module>.js`, `<module>.d.ts`). */
type OutgoingMessages = { messagesJson: string; bytes: Uint8Array; byteLengths: Uint32Array };
type WasmCore = {
  handleMessage(messageJson: string, bytes: Uint8Array, byteLengths: Uint32Array): OutgoingMessages;
  hasPendingWork(): boolean;
  runPendingWork(): OutgoingMessages;
  takeImportParseRequests(): string;
  deliverImportProgress(jobId: string, done: number, total: number): boolean;
  deliverImportResult(jobId: string, parsedJson: string): boolean;
  deliverImportFailure(jobId: string, failureJson: string): boolean;
  takeExportRequest(): OutsideExport | undefined;
  deliverExportResult(jobId: string, filename: string, mime: string, bytes: Uint8Array): boolean;
  deliverExportFailure(jobId: string, failureJson: string): boolean;
  free(): void;
};
type OutsideExport = { requestJson: string; documentBytes: Uint8Array; free(): void };
type WasmExportAnswer = {
  filename: string;
  mime: string;
  bytes: Uint8Array;
  failureJson: string | undefined;
  free(): void;
};
type StatementWatch = { statementStarts(index: number): void; statementEnds(): void };
type WasmImportParser = {
  advance(): string;
  watchStatements(watch: StatementWatch): void;
  free(): void;
};
type CoreModuleGlue = {
  initSync(options: { module: Uint8Array }): unknown;
  WasmCore: { new (appVersion: string): WasmCore; memoryBytes(): number };
};
type ParserModuleGlue = {
  initSync(options: { module: Uint8Array }): unknown;
  WasmImportParser: { new (parseRequestJson: string, bytes: Uint8Array): WasmImportParser };
};
type ExportModuleGlue = {
  initSync(options: { module: Uint8Array }): unknown;
  WasmExportWriter: { write(requestJson: string, documentBytes: Uint8Array): WasmExportAnswer };
};
type ImportParseRequest = {
  job_id: string;
  request_id: number;
  format: string;
  dialect: string | null;
  diagram_dialect: string | null;
  failed_statements?: { index: number; reason: string }[];
};
type ImportParseStep =
  | { working: { done: number; total: number } }
  | { finished: Record<string, unknown> }
  | { failed: Record<string, unknown> };

type CoreMessage = {
  id?: number;
  ok?: boolean;
  event?: string;
  result?: Record<string, unknown>;
  error?: Record<string, unknown>;
};

const repositoryRoot = resolve(import.meta.dir, "..", "..", "..");
const modulesFolder = resolve(
  repositoryRoot,
  process.env.DBTABLESKETCH_WASM_MODULES ?? join("target", "wasm-modules"),
);

/** Loads one built module synchronously from its file, as a worker would with its bytes. */
async function loadModule(moduleName: "core"): Promise<CoreModuleGlue>;
async function loadModule(moduleName: "import" | "dbml"): Promise<ParserModuleGlue>;
async function loadModule(moduleName: "export"): Promise<ExportModuleGlue>;
async function loadModule(
  moduleName: "core" | "import" | "dbml" | "export",
): Promise<CoreModuleGlue | ParserModuleGlue | ExportModuleGlue> {
  const gluePath = join(modulesFolder, moduleName, `${moduleName}.js`);
  const modulePath = join(modulesFolder, moduleName, `${moduleName}_bg.wasm`);
  if (!existsSync(gluePath) || !existsSync(modulePath)) {
    throw new Error(
      `Build the modules first: bun scripts/build-wasm.ts (looked in ${modulesFolder})`,
    );
  }
  const glue = (await import(gluePath)) as CoreModuleGlue | ParserModuleGlue | ExportModuleGlue;
  glue.initSync({ module: readFileSync(modulePath) });
  return glue;
}

/**
 * `import.wasm` on an instance of its own, as a restarted import worker gets it: the glue is
 * imported again under its own query string, so its `initSync` instantiates once more.
 */
async function loadFreshImportModule(instanceName: string): Promise<ParserModuleGlue> {
  const gluePath = join(modulesFolder, "import", "import.js");
  const glue = (await import(`${gluePath}?instance=${instanceName}`)) as ParserModuleGlue;
  glue.initSync({ module: readFileSync(join(modulesFolder, "import", "import_bg.wasm")) });
  return glue;
}

const noBytes = new Uint8Array();
const noByteLengths = new Uint32Array();

function parseMessages(outgoing: OutgoingMessages): CoreMessage[] {
  return JSON.parse(outgoing.messagesJson) as CoreMessage[];
}

function request(id: number, type: string, payload: Record<string, unknown>): string {
  return JSON.stringify({ v: 1, id, type, payload });
}

/**
 * Runs each parse `core` hands out in `import.wasm`, as the import worker will: a parser per
 * request over the request's own bytes, every step handed back to `core`.
 */
function runImportParses(core: WasmCore, importGlue: ParserModuleGlue, bytes: Uint8Array): void {
  const parseRequests = JSON.parse(core.takeImportParseRequests()) as ImportParseRequest[];
  for (const parseRequest of parseRequests) {
    const parser = new importGlue.WasmImportParser(JSON.stringify(parseRequest), bytes);
    for (let slice = 0; slice < 10_000; slice += 1) {
      const step = JSON.parse(parser.advance()) as ImportParseStep;
      if ("working" in step) {
        core.deliverImportProgress(parseRequest.job_id, step.working.done, step.working.total);
        continue;
      }
      if ("finished" in step) {
        core.deliverImportResult(parseRequest.job_id, JSON.stringify(step.finished));
      } else {
        core.deliverImportFailure(parseRequest.job_id, JSON.stringify(step.failed));
      }
      break;
    }
    parser.free();
  }
}

/** Sends one request and runs pending work (and any parse, with `importGlue`) until it answers. */
function call(
  core: WasmCore,
  id: number,
  type: string,
  payload: Record<string, unknown>,
  buffers: Uint8Array[] = [],
  importGlue?: ParserModuleGlue,
): CoreMessage {
  const bytes = new Uint8Array(buffers.reduce((total, buffer) => total + buffer.byteLength, 0));
  let offset = 0;
  for (const buffer of buffers) {
    bytes.set(buffer, offset);
    offset += buffer.byteLength;
  }
  const byteLengths = Uint32Array.from(buffers.map((buffer) => buffer.byteLength));
  const messages = parseMessages(
    core.handleMessage(request(id, type, payload), bytes, byteLengths),
  );
  if (importGlue) {
    runImportParses(core, importGlue, bytes);
  }
  for (let slice = 0; slice < 10_000; slice += 1) {
    const response = messages.find((message) => message.id === id && message.ok !== undefined);
    if (response) {
      return response;
    }
    if (!core.hasPendingWork()) {
      break;
    }
    messages.push(...parseMessages(core.runPendingWork()));
  }
  throw new Error(`No response to ${type}: ${JSON.stringify(messages)}`);
}

test("core.wasm answers hello as the Rust core, with the import requests and formats", async () => {
  const glue = await loadModule("core");
  const core = new glue.WasmCore("9.9.9");
  const hello = call(core, 1, "hello", {});
  expect(hello.ok).toBe(true);
  expect(hello.result?.core).toBe("rust");
  const capabilities = hello.result?.capabilities as string[];
  expect(capabilities).toEqual(
    expect.arrayContaining([
      "import.parse",
      "import.apply",
      "import.discard",
      "import:dbtablesketch",
      "import:sql",
      "import:rails",
      "import:dbml",
      "open:sql",
      "open:rails",
      "open:dbml",
    ]),
  );
  expect(glue.WasmCore.memoryBytes()).toBeGreaterThan(0);
  expect(glue.WasmCore.memoryBytes() % 65_536).toBe(0);
  core.free();
});

test("EX-11.4 hello lists an exporter for every format of the export dialog the browser does not render", async () => {
  const glue = await loadModule("core");
  const core = new glue.WasmCore("9.9.9");
  const capabilities = call(core, 1, "hello", {}).result?.capabilities as string[];
  core.free();
  const listedFormats = exportFormats.filter(
    ({ id, category }) => category !== "image" && id !== "dataDictionaryPdf",
  );
  expect(listedFormats.length).toBeGreaterThan(0);
  for (const { id, category } of listedFormats) {
    const coreFormat = category === "sql" ? "sql" : coreWrittenFormats[id];
    expect(coreFormat, id).toBeDefined();
    expect(capabilities).toContain(`export:${coreFormat}`);
  }
});

test("core.wasm drops text that is not JSON with a log event", async () => {
  const glue = await loadModule("core");
  const core = new glue.WasmCore("9.9.9");
  const messages = parseMessages(core.handleMessage("not json", noBytes, noByteLengths));
  expect(messages.map((message) => message.event)).toEqual(["log"]);
  core.free();
});

test("core.wasm gives a new diagram a UUIDv7 from the worker's clock and random bytes", async () => {
  const glue = await loadModule("core");
  const documentIds = [1, 2].map(() => {
    const core = new glue.WasmCore("9.9.9");
    const created = call(core, 1, "new", { name: "Blog", dialect: "postgresql" });
    core.free();
    expect(created.ok).toBe(true);
    return created.result?.document_id as string;
  });
  for (const documentId of documentIds) {
    expect(documentId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    const idMilliseconds = Number.parseInt(documentId.replaceAll("-", "").slice(0, 12), 16);
    expect(Math.abs(idMilliseconds - Date.now())).toBeLessThan(60_000);
  }
  expect(documentIds[0]).not.toBe(documentIds[1]);
});

test("core.wasm returns file bytes beside the JSON, as an index into its buffers", async () => {
  const glue = await loadModule("core");
  const core = new glue.WasmCore("9.9.9");
  call(core, 1, "new", { name: "Blog", dialect: "postgresql" });
  const outgoing = core.handleMessage(
    request(2, "serialize", { format: "dbtablesketch" }),
    noBytes,
    noByteLengths,
  );
  const [serialized] = parseMessages(outgoing);
  expect(serialized?.result).toEqual({ bytes: { $bytes: 0 } });
  expect([...outgoing.byteLengths]).toEqual([outgoing.bytes.byteLength]);
  const file = JSON.parse(new TextDecoder().decode(outgoing.bytes)) as {
    meta?: { app_version?: string };
  };
  expect(file.meta?.app_version).toBe("9.9.9");
  core.free();
});

const sqlText = [
  "CREATE TABLE users (id integer PRIMARY KEY, email text);",
  "CREATE TABLE posts (id integer PRIMARY KEY, user_id integer REFERENCES users (id));",
].join("\n");

/** The one parse request `core` has handed out since it was last asked. */
function onlyParseRequest(core: WasmCore): ImportParseRequest {
  const parseRequests = JSON.parse(core.takeImportParseRequests()) as ImportParseRequest[];
  const [parseRequest] = parseRequests;
  if (parseRequests.length !== 1 || !parseRequest) {
    throw new Error(`Expected one parse request: ${JSON.stringify(parseRequests)}`);
  }
  return parseRequest;
}

/** The table names of the open diagram, read from its serialized file. */
function tableNames(core: WasmCore, id: number): string[] {
  const outgoing = core.handleMessage(
    request(id, "serialize", { format: "dbtablesketch" }),
    noBytes,
    noByteLengths,
  );
  const file = JSON.parse(new TextDecoder().decode(outgoing.bytes)) as {
    schema: { tables: { name: string }[] };
  };
  return file.schema.tables.map((table) => table.name);
}

test("import.wasm exports only the parser and the SQL formatter, not a core or an export writer", async () => {
  const importGlue = (await loadModule("import")) as ParserModuleGlue & Record<string, unknown>;
  expect(typeof importGlue.WasmImportParser).toBe("function");
  expect(importGlue.WasmExportWriter).toBeUndefined();
  expect(importGlue.WasmCore).toBeUndefined();
});

test("export.wasm exports only the export writer, not a core or a parser", async () => {
  const exportGlue = (await loadModule("export")) as ExportModuleGlue & Record<string, unknown>;
  expect(typeof exportGlue.WasmExportWriter).toBe("function");
  expect(exportGlue.WasmImportParser).toBeUndefined();
  expect(exportGlue.WasmCore).toBeUndefined();
});

test("no module names a folder of the machine that built it", () => {
  for (const moduleName of ["core", "import", "dbml", "export"]) {
    const moduleFile = readFileSync(join(modulesFolder, moduleName, `${moduleName}_bg.wasm`));
    expect(moduleFile.includes("registry/src"), moduleName).toBe(false);
  }
});

test("import.parse waits in core.wasm, import.wasm parses the bytes and import.apply adds the tables", async () => {
  const coreGlue = await loadModule("core");
  const importGlue = await loadModule("import");
  const core = new coreGlue.WasmCore("9.9.9");
  expect(call(core, 1, "new", { name: "Blog", dialect: "postgresql" }).ok).toBe(true);
  const sqlBytes = new TextEncoder().encode(sqlText);

  const started = parseMessages(
    core.handleMessage(
      request(2, "import.parse", { bytes: { $bytes: 0 }, format: "sql", dialect: "postgresql" }),
      sqlBytes,
      Uint32Array.from([sqlBytes.byteLength]),
    ),
  );
  expect(started.map((message) => message.event)).toEqual(["progress"]);
  expect(core.hasPendingWork()).toBe(false);
  const parseRequest = onlyParseRequest(core);
  expect(parseRequest).toMatchObject({
    request_id: 2,
    format: "sql",
    dialect: "postgresql",
    diagram_dialect: "postgresql",
  });
  expect(core.takeImportParseRequests()).toBe("[]");

  const parser = new importGlue.WasmImportParser(JSON.stringify(parseRequest), sqlBytes);
  const step = JSON.parse(parser.advance()) as ImportParseStep;
  parser.free();
  if (!("finished" in step)) {
    throw new Error(`The parse did not finish: ${JSON.stringify(step)}`);
  }
  expect(core.deliverImportResult(parseRequest.job_id, JSON.stringify(step.finished))).toBe(true);
  expect(core.hasPendingWork()).toBe(true);
  const answered = parseMessages(core.runPendingWork());
  const parsed = answered.find((message) => message.id === 2);
  expect(parsed?.ok).toBe(true);
  expect(parsed?.result?.stats).toMatchObject({ tables: 2, columns: 4, relationships: 1 });

  const applied = call(core, 3, "import.apply", {
    import_id: parsed?.result?.import_id,
    on_conflict: "keep_both",
  });
  expect(applied.ok).toBe(true);
  expect(tableNames(core, 4)).toEqual(["users", "posts"]);
  core.free();
});

test("open of SQL in core.wasm opens a new diagram from the parse in import.wasm", async () => {
  const coreGlue = await loadModule("core");
  const importGlue = await loadModule("import");
  const core = new coreGlue.WasmCore("9.9.9");
  const opened = call(
    core,
    1,
    "open",
    { bytes: { $bytes: 0 }, name: "Blog" },
    [new TextEncoder().encode(sqlText)],
    importGlue,
  );
  expect(opened.ok).toBe(true);
  expect(typeof opened.result?.document_id).toBe("string");
  expect(tableNames(core, 2)).toEqual(["users", "posts"]);
  core.free();
});

test("a parse import.wasm cannot start reaches core.wasm as the request's failure", async () => {
  const coreGlue = await loadModule("core");
  const importGlue = await loadModule("import");
  const core = new coreGlue.WasmCore("9.9.9");
  call(core, 1, "new", { name: "Blog", dialect: "postgresql" });
  const sqlBytes = new TextEncoder().encode(sqlText);
  core.handleMessage(
    request(2, "import.parse", { bytes: { $bytes: 0 }, format: "sql" }),
    sqlBytes,
    Uint32Array.from([sqlBytes.byteLength]),
  );
  const parseRequest = onlyParseRequest(core);
  const parser = new importGlue.WasmImportParser(
    JSON.stringify({ ...parseRequest, format: "dbml" }),
    noBytes,
  );
  const step = JSON.parse(parser.advance()) as ImportParseStep;
  parser.free();
  if (!("failed" in step)) {
    throw new Error(`The parse did not fail: ${JSON.stringify(step)}`);
  }
  expect(step.failed).toMatchObject({ code: "unsupported" });
  expect(core.deliverImportFailure(parseRequest.job_id, JSON.stringify(step.failed))).toBe(true);
  const answered = parseMessages(core.runPendingWork()).find((message) => message.id === 2);
  expect(answered?.ok).toBe(false);
  expect(answered?.error).toEqual({
    code: "unsupported",
    message: "This core cannot import dbml yet",
    details: { format: "dbml" },
  });
  core.free();
});

test("IM-10.7 a Rails schema.rb crosses both modules, and one that is refused keeps its place", async () => {
  const coreGlue = await loadModule("core");
  const importGlue = await loadModule("import");
  const core = new coreGlue.WasmCore("9.9.9");
  call(core, 1, "new", { name: "Blog", dialect: "mysql" });
  const schemaText = `ActiveRecord::Schema[8.1].define(version: 1) do
  create_table "users", id: :uuid do |t|
  end
end
`;
  const parse = (requestId: number, text: string) =>
    call(
      core,
      requestId,
      "import.parse",
      { bytes: { $bytes: 0 } },
      [new TextEncoder().encode(text)],
      importGlue,
    );
  const parsed = parse(2, schemaText);
  expect(parsed.result).toMatchObject({
    format: "rails",
    dialect: "postgresql",
    stats: { tables: 1, columns: 1 },
  });
  const refused = parse(3, schemaText.replace("  end\n", ""));
  expect(refused.error).toMatchObject({ code: "parse_error", details: { line: 2, column: 35 } });
  core.free();
});

test("IM-09.1 dbml.wasm has only the DBML parser, and its tables cross to core.wasm", async () => {
  const coreGlue = await loadModule("core");
  const dbmlGlue = (await loadModule("dbml")) as ParserModuleGlue & Record<string, unknown>;
  expect(dbmlGlue.WasmCore).toBeUndefined();
  expect(dbmlGlue.WasmExportWriter).toBeUndefined();
  const core = new coreGlue.WasmCore("9.9.9");
  call(core, 1, "new", { name: "Blog", dialect: "sqlite" });
  const parse = (requestId: number, text: string, payload: Record<string, unknown> = {}) =>
    call(
      core,
      requestId,
      "import.parse",
      { bytes: { $bytes: 0 }, ...payload },
      [new TextEncoder().encode(text)],
      dbmlGlue,
    );
  const parsed = parse(2, "Table users {\n  id int [pk]\n  name text\n}\n");
  expect(parsed.result).toMatchObject({
    format: "dbml",
    dialect: "sqlite",
    stats: { tables: 1, columns: 2 },
  });
  const applied = call(core, 3, "import.apply", {
    import_id: parsed.result?.import_id,
    on_conflict: "keep_both",
  });
  expect(applied.ok).toBe(true);
  expect(tableNames(core, 4)).toEqual(["users"]);
  // The parsers of the other formats are not in this module.
  expect(parse(5, sqlText, { format: "sql" }).error).toMatchObject({
    code: "unsupported",
    details: { format: "sql" },
  });
  core.free();
});

/** Three tables; the middle one's default is a chain of 100,000 `1 +` terms. */
const deeplyNestedSql = `CREATE TABLE authors (id int);
CREATE TABLE totals (total int DEFAULT (${Array.from({ length: 100_000 }, () => "1").join(" + ")}));
CREATE TABLE books (id int);
`;

/** Advances a parser to its end, or to the error it throws. */
function advanceToEnd(parser: WasmImportParser): ImportParseStep | { thrown: unknown } {
  try {
    for (let slice = 0; slice < 10_000; slice += 1) {
      const step = JSON.parse(parser.advance()) as ImportParseStep;
      if (!("working" in step)) {
        return step;
      }
    }
  } catch (error) {
    return { thrown: error };
  }
  throw new Error("The parse did not end");
}

test("CR-04.7 a statement of 100,000 terms overflows import.wasm, which names it; a fresh instance skips it and reads the rest", async () => {
  const crashing = await loadFreshImportModule("crashing");
  const parseRequest: ImportParseRequest = {
    job_id: "job-1",
    request_id: 2,
    format: "sql",
    dialect: "mysql",
    diagram_dialect: null,
  };
  const bytes = new TextEncoder().encode(deeplyNestedSql);
  // Set by the watch, so TypeScript must not narrow it to its first value.
  let statementInProgress = null as number | null;
  const parser = new crashing.WasmImportParser(JSON.stringify(parseRequest), bytes);
  parser.watchStatements({
    statementStarts(index) {
      statementInProgress = index;
    },
    statementEnds() {
      statementInProgress = null;
    },
  });
  const crashed = advanceToEnd(parser);
  expect("thrown" in crashed && crashed.thrown).toBeInstanceOf(RangeError);
  expect(statementInProgress).toBe(1);

  const fresh = await loadFreshImportModule("fresh");
  const retry = new fresh.WasmImportParser(
    JSON.stringify({
      ...parseRequest,
      failed_statements: [{ index: 1, reason: "it is nested too deeply to read here" }],
    }),
    bytes,
  );
  const finished = advanceToEnd(retry);
  retry.free();
  if (!("finished" in finished)) {
    throw new Error(`The parse did not finish: ${JSON.stringify(finished)}`);
  }
  const parsed = finished.finished as {
    schema: { tables: { name: string }[] };
    warnings: { line: number; message: string }[];
    skipped: { line: number; statement: string }[];
  };
  expect(parsed.schema.tables.map((table) => table.name)).toEqual(["authors", "books"]);
  expect(parsed.warnings).toEqual([
    { line: 2, message: "This statement could not be read (it is nested too deeply to read here)" },
  ]);
  expect(parsed.skipped).toHaveLength(1);
  expect(parsed.skipped[0]?.line).toBe(2);
  expect(parsed.skipped[0]?.statement).toStartWith("CREATE TABLE totals");
});

test("a request with a malformed failed_statements list fails the parse as invalid_request", async () => {
  const importGlue = await loadModule("import");
  const parser = new importGlue.WasmImportParser(
    JSON.stringify({
      job_id: "job-1",
      request_id: 2,
      format: "sql",
      dialect: "mysql",
      diagram_dialect: null,
      failed_statements: [{ index: "one" }],
    }),
    noBytes,
  );
  const step = JSON.parse(parser.advance()) as ImportParseStep;
  parser.free();
  expect(step).toMatchObject({ failed: { code: "invalid_request" } });
});

const fixturesFolder = join(repositoryRoot, "packages", "core-protocol", "fixtures");

/** A core with a fixture diagram open. */
function coreWithDiagram(coreGlue: CoreModuleGlue, diagramPath: string): WasmCore {
  const core = new coreGlue.WasmCore("9.9.9");
  const opened = call(core, 1, "open", { bytes: { $bytes: 0 } }, [
    readFileSync(join(fixturesFolder, diagramPath)),
  ]);
  expect(opened.ok).toBe(true);
  return core;
}

/** Sends an export `core` does not write and returns the one request it hands out for it. */
function startOutsideExport(
  core: WasmCore,
  id: number,
  scope: unknown,
  format = "laravel",
  options: Record<string, unknown> = {},
) {
  const started = parseMessages(
    core.handleMessage(request(id, "export", { format, scope, options }), noBytes, noByteLengths),
  );
  expect(started.map((message) => message.event)).toEqual(["progress"]);
  expect(core.hasPendingWork()).toBe(false);
  const outsideExport = core.takeExportRequest();
  if (!outsideExport) {
    throw new Error("core.wasm handed out no export");
  }
  const exportRequest = JSON.parse(outsideExport.requestJson) as {
    job_id: string;
    request_id: number;
    exported_at: number;
  };
  const { documentBytes } = outsideExport;
  outsideExport.free();
  expect(exportRequest.request_id).toBe(id);
  expect(core.takeExportRequest()).toBeUndefined();
  return { exportRequest, documentBytes };
}

/** The golden files' export time, 2026-12-23 23:59:58 UTC. */
const goldenExportedAt = 1_798_070_398_000;

const goldenExports = [
  ...["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"].flatMap((dialect) => [
    {
      diagram: `online-shop/${dialect}.dbts.json`,
      golden: `laravel-online-shop-${dialect}.json`,
      scope: "all" as unknown,
    },
    {
      diagram: `export-files/diagrams/laravel-hard-cases-${dialect}.dbts.json`,
      golden: `laravel-hard-cases-${dialect}.json`,
      scope: "all" as unknown,
    },
  ]),
  {
    diagram: "online-shop/mysql.dbts.json",
    golden: "laravel-two-tables-mysql.json",
    scope: { ids: ["orders", "order_items"] },
  },
];

for (const { diagram, golden, scope } of goldenExports) {
  test(`EX-03.1 an export through both modules is the zip of ${golden} byte for byte`, async () => {
    const coreGlue = await loadModule("core");
    const exportGlue = await loadModule("export");
    const core = coreWithDiagram(coreGlue, diagram);
    const { exportRequest, documentBytes } = startOutsideExport(core, 2, scope);
    expect(Math.abs(exportRequest.exported_at - Date.now())).toBeLessThan(60_000);

    const answer = exportGlue.WasmExportWriter.write(
      JSON.stringify({ ...exportRequest, exported_at: goldenExportedAt }),
      documentBytes,
    );
    expect(answer.failureJson).toBeUndefined();
    expect(
      core.deliverExportResult(exportRequest.job_id, answer.filename, answer.mime, answer.bytes),
    ).toBe(true);
    answer.free();
    const outgoing = core.runPendingWork();
    const response = parseMessages(outgoing).find((message) => message.id === 2);
    expect(response?.result).toMatchObject({ mime: "application/zip", bytes: { $bytes: 0 } });
    expect(response?.result?.filename).toEndWith("-laravel-migrations.zip");

    const files = JSON.parse(
      readFileSync(join(fixturesFolder, "export-files", golden), "utf8"),
    ) as ExportedFile[];
    expect(Buffer.from(outgoing.bytes).equals(zipOf(files, goldenExportedAt))).toBe(true);
    core.free();
  });
}

for (const { diagram, golden, scope } of goldenExports) {
  test(`EX-05.4 an export through both modules is the zip of ${golden.replace("laravel", "adonisjs")} for each version`, async () => {
    const coreGlue = await loadModule("core");
    const exportGlue = await loadModule("export");
    const core = coreWithDiagram(coreGlue, diagram);
    const goldenFiles = JSON.parse(
      readFileSync(
        join(fixturesFolder, "export-files", golden.replace("laravel", "adonisjs")),
        "utf8",
      ),
    ) as ExportedFile[];
    for (const [index, version] of ["7", "6"].entries()) {
      const id = index + 2;
      const { exportRequest, documentBytes } = startOutsideExport(core, id, scope, "adonis", {
        adonis_version: `v${version}`,
      });
      const answer = exportGlue.WasmExportWriter.write(
        JSON.stringify({ ...exportRequest, exported_at: goldenExportedAt }),
        documentBytes,
      );
      expect(answer.failureJson).toBeUndefined();
      expect(
        core.deliverExportResult(exportRequest.job_id, answer.filename, answer.mime, answer.bytes),
      ).toBe(true);
      answer.free();
      const outgoing = core.runPendingWork();
      const response = parseMessages(outgoing).find((message) => message.id === id);
      expect(response?.result?.filename).toEndWith("-adonis-migrations.zip");
      // The golden files are those of version 7, which each names at the top.
      const files = goldenFiles.map(({ path, text }) => ({
        path,
        text: text.replace("// AdonisJS 7 migration", `// AdonisJS ${version} migration`),
      }));
      expect(Buffer.from(outgoing.bytes).equals(zipOf(files, goldenExportedAt))).toBe(true);
    }
    core.free();
  });
}

const goldenDrafts = [
  ...["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"].flatMap((dialect) => [
    {
      diagram: `online-shop/${dialect}.dbts.json`,
      golden: `blueprint-online-shop-${dialect}.json`,
      scope: "all" as unknown,
    },
    {
      diagram: `export-files/diagrams/laravel-hard-cases-${dialect}.dbts.json`,
      golden: `blueprint-laravel-hard-cases-${dialect}.json`,
      scope: "all" as unknown,
    },
  ]),
  {
    diagram: "online-shop/postgresql.dbts.json",
    golden: "blueprint-two-tables-postgresql.json",
    scope: { ids: ["orders", "order_items"] },
  },
];

for (const { diagram, golden, scope } of goldenDrafts) {
  test(`EX-04.4 an export through both modules is the draft of ${golden} byte for byte`, async () => {
    const coreGlue = await loadModule("core");
    const exportGlue = await loadModule("export");
    const core = coreWithDiagram(coreGlue, diagram);
    const { exportRequest, documentBytes } = startOutsideExport(
      core,
      2,
      scope,
      "laravel_blueprint",
    );
    const answer = exportGlue.WasmExportWriter.write(JSON.stringify(exportRequest), documentBytes);
    expect(answer.failureJson).toBeUndefined();
    expect(
      core.deliverExportResult(exportRequest.job_id, answer.filename, answer.mime, answer.bytes),
    ).toBe(true);
    answer.free();
    const outgoing = core.runPendingWork();
    const expected = JSON.parse(
      readFileSync(join(fixturesFolder, "export-files", golden), "utf8"),
    ) as { filename: string; mime: string; content: string };
    const response = parseMessages(outgoing).find((message) => message.id === 2);
    expect(response?.result).toMatchObject({ filename: expected.filename, mime: expected.mime });
    expect(Buffer.from(outgoing.bytes).equals(Buffer.from(expected.content))).toBe(true);
    core.free();
  });
}

test("EX-03.1 an unknown object in the scope fails in core.wasm at once, and export.wasm's failure reaches the request", async () => {
  const coreGlue = await loadModule("core");
  const exportGlue = await loadModule("export");
  const core = coreWithDiagram(coreGlue, "online-shop/mysql.dbts.json");
  const refused = call(core, 2, "export", { format: "laravel", scope: { ids: ["missing"] } });
  expect(refused.error).toMatchObject({ code: "not_found", details: { id: "missing" } });
  expect(core.takeExportRequest()).toBeUndefined();

  const { exportRequest, documentBytes } = startOutsideExport(core, 3, "all");
  const answer = exportGlue.WasmExportWriter.write(
    JSON.stringify({ ...exportRequest, format: "rails" }),
    documentBytes,
  );
  expect(core.deliverExportFailure(exportRequest.job_id, answer.failureJson ?? "")).toBe(true);
  answer.free();
  const failed = parseMessages(core.runPendingWork()).find((message) => message.id === 3);
  expect(failed?.error).toEqual({
    code: "unsupported",
    message: "This core cannot export rails yet",
    details: { format: "rails" },
  });
  core.free();
});

/** The answer of an export through both modules: the file's name, media type and bytes, or its error. */
type ExportEnd =
  | { filename: string; mime: string; bytes: Uint8Array }
  | { error: Record<string, unknown> | undefined };

/** Sends an export and has `export.wasm` write it when `core.wasm` hands it out. */
function exportThroughModules(
  core: WasmCore,
  exportGlue: ExportModuleGlue,
  id: number,
  payload: Record<string, unknown>,
): ExportEnd {
  let outgoing = core.handleMessage(request(id, "export", payload), noBytes, noByteLengths);
  const outsideExport = core.takeExportRequest();
  if (outsideExport) {
    const { job_id: jobId } = JSON.parse(outsideExport.requestJson) as { job_id: string };
    const answer = exportGlue.WasmExportWriter.write(
      outsideExport.requestJson,
      outsideExport.documentBytes,
    );
    outsideExport.free();
    const isDelivered =
      answer.failureJson === undefined
        ? core.deliverExportResult(jobId, answer.filename, answer.mime, answer.bytes)
        : core.deliverExportFailure(jobId, answer.failureJson);
    answer.free();
    expect(isDelivered).toBe(true);
    outgoing = core.runPendingWork();
  }
  const response = parseMessages(outgoing).find((message) => message.id === id);
  if (!response?.ok) {
    return { error: response?.error };
  }
  return {
    filename: response.result?.filename as string,
    mime: response.result?.mime as string,
    bytes: outgoing.bytes,
  };
}

/** One entry of `fixtures/export/`: a request and the answer both native cores give. */
type ExportEntry = {
  format: string;
  scope: unknown;
  options: Record<string, unknown>;
  filename: string;
  mime: string;
  text: string;
};

/** The file a case of `fixtures/export/` exports, from the repository root. */
function exportCaseDiagram(caseName: string): string {
  if (["markdown-hard-text", "sqlserver-hard-cases"].includes(caseName)) {
    return `packages/core-protocol/fixtures/export/diagrams/${caseName}.dbts.json`;
  }
  return caseName.startsWith("online-shop-")
    ? `packages/core-protocol/fixtures/online-shop/${caseName.slice("online-shop-".length)}.dbts.json`
    : `packages/file-format/fixtures/valid/${caseName}.dbts.json`;
}

const jsonFilesIn = (folder: string) =>
  readdirSync(folder)
    .filter((fileName) => fileName.endsWith(".json"))
    .sort();

/** The SQL import fixtures by path, whose diagrams `fixtures/export/sql-import/` exports. */
const sqlImportPaths = Object.keys(
  JSON.parse(
    readFileSync(join(fixturesFolder, "sql-statements", "statement-lines.json"), "utf8"),
  ) as Record<string, unknown>,
);

const exportCases = [
  ...jsonFilesIn(join(fixturesFolder, "export")).map((fileName) => ({
    fixture: fileName,
    diagram: exportCaseDiagram(fileName.slice(0, -".json".length)),
  })),
  ...sqlImportPaths.map((sqlPath) => ({
    fixture: `sql-import/${sqlPath.replaceAll("/", "-")}.json`,
    diagram: `apps/web/src/lib/core/ts-core/import/sql/fixtures/${sqlPath}`,
  })),
];

test("the export fixtures are all in the cases below", () => {
  const sqlImportFixtures = jsonFilesIn(join(fixturesFolder, "export", "sql-import"));
  expect(sqlImportFixtures.length).toBe(28);
  const checked = exportCases.map(({ fixture }) => fixture);
  expect(checked).toEqual(
    expect.arrayContaining(sqlImportFixtures.map((fileName) => `sql-import/${fileName}`)),
  );
  expect(checked.length).toBe(sqlImportFixtures.length + 10);
});

for (const { fixture, diagram } of exportCases) {
  test(`EX-02.1 EX-10.4 every export of ${fixture} comes out of the modules byte for byte`, async () => {
    const coreGlue = await loadModule("core");
    const exportGlue = await loadModule("export");
    const core = new coreGlue.WasmCore("0.0.0");
    const opened = call(
      core,
      1,
      "open",
      { bytes: { $bytes: 0 } },
      [readFileSync(join(repositoryRoot, diagram))],
      await loadModule("import"),
    );
    expect(opened.ok).toBe(true);
    const entries = JSON.parse(
      readFileSync(join(fixturesFolder, "export", fixture), "utf8"),
    ) as ExportEntry[];
    expect(entries.length).toBeGreaterThan(0);
    for (const [index, { format, scope, options, filename, mime, text }] of entries.entries()) {
      const place = `entry ${index} (${format})`;
      const written = exportThroughModules(core, exportGlue, index + 2, { format, scope, options });
      if ("error" in written) {
        throw new Error(`${place}: ${JSON.stringify(written.error)}`);
      }
      expect(written.filename, place).toBe(filename);
      expect(written.mime, place).toBe(mime);
      expect(Buffer.from(written.bytes).equals(Buffer.from(text)), place).toBe(true);
    }
    core.free();
  });
}

test("a read-only diagram of a newer version exports as SQL and Markdown, and json refuses it", async () => {
  const coreGlue = await loadModule("core");
  const exportGlue = await loadModule("export");
  const core = new coreGlue.WasmCore("9.9.9");
  const opened = call(core, 1, "open", { bytes: { $bytes: 0 } }, [
    readFileSync(
      join(repositoryRoot, "packages/file-format/fixtures/newer/blog-version-9.dbts.json"),
    ),
  ]);
  expect(opened.result?.read_only).toBe(true);
  for (const [index, { format, part }] of [
    { format: "sql", part: "CREATE TABLE users" },
    { format: "markdown_ai", part: "### users" },
  ].entries()) {
    const written = exportThroughModules(core, exportGlue, index + 2, { format, scope: "all" });
    if ("error" in written) {
      throw new Error(`${format}: ${JSON.stringify(written.error)}`);
    }
    expect(Buffer.from(written.bytes).toString(), format).toContain(part);
  }
  expect(exportThroughModules(core, exportGlue, 9, { format: "json", scope: "all" })).toMatchObject(
    {
      error: { code: "unsupported" },
    },
  );
  core.free();
});

test("an export refused by core.wasm or by export.wasm fails as in the native core", async () => {
  const coreGlue = await loadModule("core");
  const exportGlue = await loadModule("export");
  const core = coreWithDiagram(coreGlue, "online-shop/mysql.dbts.json");
  const noScope = {
    code: "invalid_request",
    message: 'export needs a scope: "all" or { ids }',
  };
  const wrongOptions = { code: "invalid_request", message: "export options must be an object" };
  // The errors the native core's tests write out (export/tests.rs, export/sql/tests.rs).
  const refusals: { payload: Record<string, unknown>; error: Record<string, unknown> }[] = [
    {
      payload: { scope: "all" },
      error: {
        code: "unsupported",
        message: "This core cannot export undefined yet",
        details: {},
      },
    },
    ...["png", 7].map((format) => ({
      payload: { format, scope: 1, options: [] },
      error: {
        code: "unsupported",
        message: `This core cannot export ${format} yet`,
        details: { format },
      },
    })),
    ...["sql", "markdown_ai"].flatMap((format) => [
      ...[[], "dialect", 3].map((options) => ({
        payload: { format, scope: 1, options },
        error: wrongOptions,
      })),
      ...[null, "everything", {}, { ids: "orders" }, ["orders"]].map((scope) => ({
        payload: { format, scope },
        error: noScope,
      })),
      { payload: { format }, error: noScope },
      {
        payload: { format, scope: { ids: [] } },
        error: { code: "invalid_request", message: "export needs at least one id" },
      },
      ...["missing", 12].map((id) => ({
        payload: { format, scope: { ids: ["orders", id] } },
        error: {
          code: "not_found",
          message: `Object ${id} does not exist`,
          details: { id },
        },
      })),
    ]),
    ...[
      "include_records",
      "include_drop_statements",
      "include_comments",
      "wrap_in_transaction",
    ].map((name) => ({
      payload: { format: "sql", scope: "all", options: { [name]: "yes" } },
      error: { code: "invalid_request", message: `${name} must be true or false` },
    })),
    {
      payload: { format: "sql", scope: "all", options: { wrap_in_transaction: true } },
      error: {
        code: "invalid_request",
        message: "MySQL cannot run DDL inside a transaction",
      },
    },
  ];
  for (const [index, { payload, error }] of refusals.entries()) {
    expect(
      exportThroughModules(core, exportGlue, index + 2, payload),
      JSON.stringify(payload),
    ).toEqual({ error });
  }
  core.free();
});

test("an export cancelled while export.wasm still loads fails at once, and its late answer is dropped", async () => {
  const coreGlue = await loadModule("core");
  const exportGlue = await loadModule("export");
  const core = coreWithDiagram(coreGlue, "online-shop/mysql.dbts.json");
  const { exportRequest, documentBytes } = startOutsideExport(core, 2, "all", "sql");
  expect(call(core, 3, "cancel", { job_id: exportRequest.job_id }).ok).toBe(true);
  const cancelled = parseMessages(core.runPendingWork()).find((message) => message.id === 2);
  expect(cancelled?.error).toMatchObject({
    code: "cancelled",
    message: "Export was cancelled",
  });
  const answer = exportGlue.WasmExportWriter.write(JSON.stringify(exportRequest), documentBytes);
  expect(
    core.deliverExportResult(exportRequest.job_id, answer.filename, answer.mime, answer.bytes),
  ).toBe(false);
  answer.free();
  expect(core.hasPendingWork()).toBe(false);
  core.free();
});

test("export.wasm holds no SQL parser and core.wasm no SQL or Markdown writer", () => {
  const moduleFile = (moduleName: string) =>
    readFileSync(join(modulesFolder, moduleName, `${moduleName}_bg.wasm`));
  const inMarkdownWriter = "-for-ai.md";
  const inSqlWriter = "exported from DBTableSketch";
  expect(moduleFile("import").includes("sqlparser")).toBe(true);
  expect(moduleFile("export").includes("sqlparser")).toBe(false);
  for (const text of [inMarkdownWriter, inSqlWriter]) {
    expect(moduleFile("export").includes(text), text).toBe(true);
    expect(moduleFile("core").includes(text), text).toBe(false);
  }
});

test("IM-09.1 IM-09.6 dbml.wasm reads every DBML fixture as the native core does", async () => {
  const dbmlGlue = await loadModule("dbml");
  const fixtureFolder = join(repositoryRoot, "packages/core-protocol/fixtures/dbml-import");
  const readFixture = (fileName: string) => readFileSync(join(fixtureFolder, fileName));
  const cases = JSON.parse(readFixture("cases.json").toString()) as {
    name: string;
    dialect: string | null;
  }[];
  expect(cases.length).toBeGreaterThan(10);
  for (const { name, dialect } of cases) {
    const text = readFixture(`${name}.dbml`);
    const parser = new dbmlGlue.WasmImportParser(
      JSON.stringify({ format: "dbml", dialect, diagram_dialect: null }),
      text,
    );
    const step = advanceToEnd(parser);
    parser.free();
    // The import has its text too, which the fixture does not hold a second time.
    const expected = JSON.parse(readFixture(`${name}.json`).toString()) as object;
    expect(step, name).toEqual({ finished: { ...expected, dbml_text: text.toString() } });
  }
});

/** One DBML text read by `dbml.wasm` to its end. */
async function readDbml(text: string): Promise<ImportParseStep | { thrown: unknown }> {
  const dbmlGlue = await loadModule("dbml");
  const parser = new dbmlGlue.WasmImportParser(
    JSON.stringify({ format: "dbml", dialect: "postgresql", diagram_dialect: null }),
    new TextEncoder().encode(text),
  );
  const step = advanceToEnd(parser);
  if (!("thrown" in step)) {
    parser.free();
  }
  return step;
}

test("IM-09.7 a DBML text with a syntax error is refused at its line and column, across both modules", async () => {
  const coreGlue = await loadModule("core");
  const dbmlGlue = await loadModule("dbml");
  const core = new coreGlue.WasmCore("9.9.9");
  call(core, 1, "new", { name: "Blog", dialect: "postgresql" });
  const text = "Table users {\n  id int [pk]\n}\nTable posts {\n  id int\n  title\n}\n";
  const refused = call(
    core,
    2,
    "import.parse",
    { bytes: { $bytes: 0 } },
    [new TextEncoder().encode(text)],
    dbmlGlue,
  );
  expect(refused.error).toEqual({
    code: "parse_error",
    message: 'Line 6, column 3: Column "title" needs a type, for example "title text".',
    details: { line: 6, column: 3 },
  });
  expect(tableNames(core, 3)).toEqual([]);
  core.free();
});

const hostileBytes = 10 * 1024 * 1024;

/** `part` over and over, as long as the largest import. */
const repeated = (part: string) => part.repeat(Math.floor(hostileBytes / part.length));

for (const { name, text, line } of [
  { name: "open braces", text: () => repeated("{"), line: 1 },
  { name: "nested notes", text: () => `Table a {\n${repeated("Note {\n")}`, line: 2 },
]) {
  test(`IM-09.7 10 MB of ${name} is refused with its place, not a crash`, async () => {
    const step = await readDbml(text().slice(0, hostileBytes));
    expect(step).toMatchObject({ failed: { code: "parse_error", details: { line } } });
  });
}

test("IM-09.7 a table with a name of 10 MB is read, not a crash", async () => {
  const ending = " {\n  id int\n}\n";
  const step = await readDbml(`Table ${"a".repeat(hostileBytes - 100)}${ending}`);
  expect(Object.keys(step)).toEqual(["finished"]);
});

test("IM-09.7 a chain of 20,000 tables, each on the next, is read with a note, not a crash", async () => {
  const tables = Array.from(
    { length: 20_000 },
    (_, index) => `Table t${index} {\n  id int [pk, ref: > t${index + 1}.id]\n}\n`,
  );
  const step = await readDbml(`${tables.join("")}Note about {\n  'A chain'\n}\n`);
  expect(Object.keys(step)).toEqual(["finished"]);
});
