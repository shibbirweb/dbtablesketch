// The Rust core from WebAssembly formats SQL as the app runs it, in its Web Workers, to the bytes of
// the shared cases (TL-01, packages/core-protocol/fixtures/sql-format/), which the native core is
// held to in crates/dbtablesketch-core/tests/sql_format_fixtures.rs. The module comes from
// `bun run build:wasm`.
import { readFileSync } from "node:fs";

import type { Dialect, SqlFormatOptions } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test } from "vitest";

import { CoreClient, CoreRequestError } from "./core-client";
import { startWasmCoreWorkers } from "./start-core-worker";
import { workerTransport } from "./worker-transport";

type SqlFormatCase = {
  name: string;
  criterion: string;
  dialect: Dialect;
  input: string;
  options: SqlFormatOptions;
};

function fixtureText(fileName: string): string {
  const fixturesFolder = "../../../../../packages/core-protocol/fixtures/sql-format/";
  return readFileSync(new URL(fixturesFolder + fileName, import.meta.url), "utf8");
}

const cases = JSON.parse(fixtureText("cases.json")) as SqlFormatCase[];

let client: CoreClient;

beforeEach(() => {
  client = new CoreClient(startWasmCoreWorkers());
});

afterEach(() => {
  client.close();
});

async function checkCases(criterion: string) {
  const casesOfCriterion = cases.filter((sqlCase) => sqlCase.criterion === criterion);
  expect(casesOfCriterion.length).toBeGreaterThanOrEqual(5);
  for (const { name, dialect, input, options } of casesOfCriterion) {
    const { text } = await client.request("sql.format", {
      text: fixtureText(input),
      dialect,
      options,
    });
    expect(text, name).toBe(fixtureText(`${name}.sql`));
    const again = await client.request("sql.format", { text, dialect, options });
    expect(again.text, `${name}, formatted again`).toBe(text);
  }
}

test("TL-01.2 the WebAssembly core gives every option value's output, byte for byte", async () => {
  await checkCases("TL-01.2");
}, 30_000);

test("TL-01.3 TL-01.4 the WebAssembly core gives every dialect's output, byte for byte, and the same formatted again", async () => {
  await checkCases("TL-01.3");
}, 30_000);

test("TL-01.5 text that is not closed is refused with its line and column, and one over the limit before it is read", async () => {
  const refusal = async (text: string) =>
    client.request("sql.format", { text, dialect: "postgresql" }).then(
      () => null,
      (error: unknown) => error as CoreRequestError,
    );
  expect(await refusal("select 1;\nselect 'one")).toMatchObject({
    code: "parse_error",
    message: "Line 2, column 8: This string is not closed",
    details: { line: 2, column: 8 },
  });
  expect(await refusal(`'${"x".repeat(10 * 1024 * 1024)}`)).toMatchObject({ code: "too_large" });
}, 30_000);

test("the TypeScript core has no formatter and says so", async () => {
  const typescriptClient = new CoreClient(
    workerTransport(new Worker(new URL("./core-worker.ts", import.meta.url), { type: "module" })),
  );
  await expect(
    typescriptClient.request("sql.format", { text: "select 1", dialect: "mysql" }),
  ).rejects.toMatchObject({ code: "unsupported" });
  typescriptClient.close();
});
