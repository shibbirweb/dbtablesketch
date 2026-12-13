// The two WebAssembly modules built by `scripts/build-wasm.ts` (CR-04.1), loaded through their
// generated `--target web` glue: `core` answers `hello` without any import format, and `import`
// carries the import parsers, so it parses a two-table PostgreSQL text.
//
//     bun scripts/build-wasm.ts
//     bun test crates/dbtablesketch-wasm/tests/
//
// DBTABLESKETCH_WASM_MODULES names another output folder (`bun scripts/build-wasm.ts --out`).
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** What the tests use of a module's generated glue (`<module>.js`, `<module>.d.ts`). */
type OutgoingMessages = { messagesJson: string; bytes: Uint8Array; byteLengths: Uint32Array };
type WasmCore = {
  handleMessage(messageJson: string, bytes: Uint8Array, byteLengths: Uint32Array): OutgoingMessages;
  hasPendingWork(): boolean;
  runPendingWork(): OutgoingMessages;
  free(): void;
};
type WasmModuleGlue = {
  initSync(options: { module: Uint8Array }): unknown;
  WasmCore: { new (appVersion: string): WasmCore; memoryBytes(): number };
};

type CoreMessage = {
  id?: number;
  ok?: boolean;
  event?: string;
  result?: Record<string, unknown>;
};

const repositoryRoot = resolve(import.meta.dir, "..", "..", "..");
const modulesFolder = resolve(
  repositoryRoot,
  process.env.DBTABLESKETCH_WASM_MODULES ?? join("target", "wasm-modules"),
);

/** Loads one built module synchronously from its file, as a worker would with its bytes. */
async function loadModule(moduleName: "core" | "import"): Promise<WasmModuleGlue> {
  const gluePath = join(modulesFolder, moduleName, `${moduleName}.js`);
  const modulePath = join(modulesFolder, moduleName, `${moduleName}_bg.wasm`);
  if (!existsSync(gluePath) || !existsSync(modulePath)) {
    throw new Error(
      `Build the modules first: bun scripts/build-wasm.ts (looked in ${modulesFolder})`,
    );
  }
  const glue = (await import(gluePath)) as WasmModuleGlue;
  glue.initSync({ module: readFileSync(modulePath) });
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

/** Sends one request and runs pending work until its response arrives. */
function call(
  core: WasmCore,
  id: number,
  type: string,
  payload: Record<string, unknown>,
  buffers: Uint8Array[] = [],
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

test("core.wasm answers hello as the Rust core, with no import format", async () => {
  const glue = await loadModule("core");
  const core = new glue.WasmCore("9.9.9");
  const hello = call(core, 1, "hello", {});
  expect(hello.ok).toBe(true);
  expect(hello.result?.core).toBe("rust");
  const capabilities = hello.result?.capabilities as string[];
  expect(capabilities.length).toBeGreaterThan(0);
  expect(capabilities.filter((capability) => capability.startsWith("import:"))).toEqual([]);
  expect(capabilities).not.toContain("import.parse");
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

test("import.wasm carries the import parsers and parses a two-table PostgreSQL text", async () => {
  const glue = await loadModule("import");
  const core = new glue.WasmCore("9.9.9");
  const hello = call(core, 1, "hello", {});
  expect(hello.result?.capabilities as string[]).toContain("import:sql");
  expect(call(core, 2, "new", { name: "Blog", dialect: "postgresql" }).ok).toBe(true);
  const sqlText = [
    "CREATE TABLE users (id integer PRIMARY KEY, email text);",
    "CREATE TABLE posts (id integer PRIMARY KEY, user_id integer REFERENCES users (id));",
  ].join("\n");
  const parsed = call(
    core,
    3,
    "import.parse",
    { bytes: { $bytes: 0 }, format: "sql", dialect: "postgresql" },
    [new TextEncoder().encode(sqlText)],
  );
  expect(parsed.ok).toBe(true);
  expect(parsed.result?.stats).toMatchObject({ tables: 2, columns: 4, relationships: 1 });
  core.free();
});
