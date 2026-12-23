// The WebAssembly modules built by `scripts/build-wasm.ts` (CR-04.1), loaded through their
// generated `--target web` glue: `core` answers every request and keeps the import sessions, and
// `import` exports only the parser (D1 of the rust-core-wasm plan, D11), so an import runs across
// both: `core` hands out a parse request, `import` parses the bytes, `core` takes its steps. A
// framework export goes the same way through `export`, which exports only the export writer.
//
//     bun scripts/build-wasm.ts
//     bun test crates/dbtablesketch-wasm/tests/
//
// DBTABLESKETCH_WASM_MODULES names another output folder (`bun scripts/build-wasm.ts --out`).
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import type { ExportedFile } from "../../../apps/web/src/lib/core/ts-core/export/exporter";
import { zipOf } from "../../../apps/web/src/lib/core/ts-core/export/zip-file";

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

test("import.wasm exports only the parser, not a core or an export writer", async () => {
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

/** Sends a framework export and returns the one request `core` hands out for it. */
function startFrameworkExport(core: WasmCore, id: number, scope: unknown, format = "laravel") {
  const started = parseMessages(
    core.handleMessage(
      request(id, "export", { format, scope, options: {} }),
      noBytes,
      noByteLengths,
    ),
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
  ...["mysql", "mariadb", "postgresql", "sqlite"].flatMap((dialect) => [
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
    const { exportRequest, documentBytes } = startFrameworkExport(core, 2, scope);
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

const goldenDrafts = [
  ...["mysql", "mariadb", "postgresql", "sqlite"].flatMap((dialect) => [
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
    const { exportRequest, documentBytes } = startFrameworkExport(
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

  const { exportRequest, documentBytes } = startFrameworkExport(core, 3, "all");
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
    const parser = new dbmlGlue.WasmImportParser(
      JSON.stringify({ format: "dbml", dialect, diagram_dialect: null }),
      readFixture(`${name}.dbml`),
    );
    const step = advanceToEnd(parser);
    parser.free();
    expect(step, name).toEqual({ finished: JSON.parse(readFixture(`${name}.json`).toString()) });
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
