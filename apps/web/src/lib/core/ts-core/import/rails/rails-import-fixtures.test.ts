// The shared Rails cases (packages/core-protocol/fixtures/rails-import/): the objects and the log of
// each `schema.rb`, and what every type of the table becomes in every dialect. The Rust core's test
// (crates/dbtablesketch-core/tests/rails_import.rs) reads the same files.
// `WRITE_RAILS_IMPORT_FIXTURES=1` rewrites the results from this core.
import { readFileSync, writeFileSync } from "node:fs";

import type { Dialect } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import type { ParsedImport } from "../importer";
import { RailsSchemaReading, readSchemaCalls } from "./rails-tables";
import { railsTypes, type RailsDialect } from "./rails-types";

const fixturesFolder = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/rails-import/",
  import.meta.url,
);
const casesFile = new URL("cases.json", fixturesFolder);
const typesFile = new URL("types.json", fixturesFolder);
const isWritingFixtures = process.env.WRITE_RAILS_IMPORT_FIXTURES === "1";

type RailsCase = { name: string; source: string; results: Record<string, unknown> };
/** A call in a table's block, and the column it makes in each dialect. */
type TypeCase = { call: string; results: Record<string, unknown> };

const dialects: RailsDialect[] = ["postgresql", "mysql", "mariadb", "sqlite"];

/** The options that size a type, besides every type of the table without any. */
const sizedCalls = [
  "string: limit: 50",
  "text: limit: 255",
  "text: limit: 65535",
  "text: limit: 65536",
  "text: limit: 16777216",
  "text: limit: 4294967296",
  "text: size: :medium",
  "text: size: :huge",
  "blob: size: :long",
  "binary: limit: 16",
  "binary: limit: 4095",
  "binary: limit: 4096",
  "binary: limit: 65536",
  "binary: size: :tiny",
  ...[1, 2, 3, 4, 5, 8, 9].map((limit) => `integer: limit: ${limit}`),
  "unsigned_integer: limit: 2",
  "float: limit: 24",
  "float: limit: 25",
  "float: limit: 54",
  "decimal: precision: 10, scale: 2",
  "decimal: precision: 10",
  "decimal: scale: 2",
  "numeric: precision: 5, scale: 0",
  "datetime: precision: nil",
  "datetime: precision: 3",
  "datetime: precision: 7",
  "timestamp: precision: 6",
  "timestamptz: precision: 3",
  "time: precision: 0",
  "interval: precision: 3",
  "bit: limit: 8",
  "bit_varying: limit: 8",
].map((written) => written.replace(/^(\w+): /, 't.$1 "value", '));

const plainCalls = [...railsTypes.keys()].map((typeName) => `t.${typeName} "value"`);

function readRailsSchema(source: string, dialect: Dialect): ParsedImport {
  const reading = new RailsSchemaReading(dialect);
  for (const call of readSchemaCalls(source)) {
    reading.read(call);
  }
  return reading.finish();
}

function importResult(source: string, dialect: Dialect): unknown {
  const { payload, ...parsed } = readRailsSchema(source, dialect);
  const { warnings, skipped, outside_foreign_keys } = parsed;
  const { schemas, enums, tables, relationships } = payload.schema;
  return {
    dialect: parsed.dialect,
    schemas,
    enums,
    tables,
    relationships,
    warnings,
    skipped,
    outside_foreign_keys,
  };
}

function columnResult(call: string, dialect: Dialect): unknown {
  const { payload, warnings, skipped } = readRailsSchema(
    `create_table "types", id: false do |t|\n  ${call}\nend\n`,
    dialect,
  );
  expect(skipped).toEqual([]);
  const [column] = payload.schema.tables[0]!.columns;
  const { type, nullable, unsigned, auto_increment } = column!;
  const messages = warnings.map((warning) => warning.message);
  return { type, nullable, unsigned, auto_increment, warnings: messages };
}

function resultsOf(
  readDialects: string[],
  read: (dialect: Dialect) => unknown,
): Record<string, unknown> {
  return Object.fromEntries(readDialects.map((dialect) => [dialect, read(dialect as Dialect)]));
}

if (isWritingFixtures) {
  const cases = JSON.parse(readFileSync(casesFile, "utf8")) as RailsCase[];
  for (const railsCase of cases) {
    railsCase.results = resultsOf(Object.keys(railsCase.results), (dialect) =>
      importResult(railsCase.source, dialect),
    );
  }
  writeFileSync(casesFile, `${JSON.stringify(cases, null, 2)}\n`);
  const types = [...plainCalls, ...sizedCalls].map((call) => ({
    call,
    results: resultsOf(dialects, (dialect) => columnResult(call, dialect)),
  }));
  writeFileSync(typesFile, `${JSON.stringify(types, null, 2)}\n`);
}

describe("shared Rails cases", () => {
  const cases = JSON.parse(readFileSync(casesFile, "utf8")) as RailsCase[];

  for (const { name, source, results } of cases) {
    for (const [dialect, result] of Object.entries(results)) {
      test(`${name} (${dialect})`, () => {
        expect(importResult(source, dialect as Dialect)).toEqual(result);
      });
    }
  }
});

describe("the table of Rails types", () => {
  const types = JSON.parse(readFileSync(typesFile, "utf8")) as TypeCase[];

  test("IM-10.3 the fixture has every row of the table and every size", () => {
    expect(types.map(({ call }) => call)).toEqual([...plainCalls, ...sizedCalls]);
    for (const { results } of types) {
      expect(Object.keys(results)).toEqual(dialects);
    }
  });

  for (const { call, results } of types) {
    for (const [dialect, result] of Object.entries(results)) {
      test(`IM-10.3 ${call} (${dialect})`, () => {
        expect(columnResult(call, dialect as Dialect)).toEqual(result);
      });
    }
  }
});
