// The shared conversions (packages/core-protocol/fixtures/dialect-conversion/sqlserver.json): what
// each pair with SQL Server makes of every type name, some parameters and every default function it
// rewrites. The Rust core's test (dialect_conversion/sqlserver_tests.rs) reads the same file, so both
// cores convert alike. `WRITE_DIALECT_CONVERSION_FIXTURES=1` rewrites the file from this core.
import { readFileSync, writeFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { columnTypeText } from "../column-type-text";
import { typeCatalog } from "../type-catalog";
import { convertDefault, convertNamedType } from "./change-dialect";
import { dialectConversions } from "./dialect-conversions";

const conversionFile = new URL(
  "../../../../../../../packages/core-protocol/fixtures/dialect-conversion/sqlserver.json",
  import.meta.url,
);

const isWritingFixtures = process.env.WRITE_DIALECT_CONVERSION_FIXTURES === "1";

/** Parameters every type name is converted with: none, small ones, and some over a limit. */
const parameterLists: (number | string)[][] = [
  [],
  [1],
  [7],
  [36],
  [53],
  [300],
  [9000, 40],
  ["MAX"],
];

const conversionsWithSqlserver = dialectConversions
  .filter((conversion) => [conversion.from, conversion.to].includes("sqlserver"))
  .map((conversion) => {
    const typeNames = typeCatalog(conversion.from).types.flatMap((catalogType) => [
      catalogType.name,
      ...catalogType.aliases,
    ]);
    const mappedNames = conversion.types.map((mapping) => mapping.from);
    const names = [...new Set([...typeNames, ...mappedNames, "citext"])].sort();
    const types = names.flatMap((name) =>
      parameterLists.map((params) => {
        const { type, isExact } = convertNamedType({ name, params, array_dims: 0 }, conversion);
        return [name, params, columnTypeText(type, new Map()), isExact];
      }),
    );
    const newTypeNames = ["datetime2", ...Object.keys(conversion.defaultFunctionsByType ?? {})];
    const defaults = newTypeNames.flatMap((newTypeName) =>
      Object.keys(conversion.defaultFunctions)
        .sort()
        .map((written) => {
          const rewritten = convertDefault(
            { kind: "expression", value: written },
            { name: newTypeName, params: [], array_dims: 0 },
            conversion,
          );
          return [newTypeName, written, rewritten?.kind === "expression" ? rewritten.value : null];
        }),
    );
    return { from: conversion.from, to: conversion.to, types, defaults };
  });

/** One conversion a line, so a change shows as the lines it changes. */
function fixtureText(): string {
  const pairs = conversionsWithSqlserver.map(({ from, to, types, defaults }) => {
    const lines = (rows: unknown[]) => rows.map((row) => `   ${JSON.stringify(row)}`).join(",\n");
    return ` {\n  "from": "${from}",\n  "to": "${to}",\n  "types": [\n${lines(types)}\n  ],\n  "defaults": [\n${lines(defaults)}\n  ]\n }`;
  });
  return `[\n${pairs.join(",\n")}\n]\n`;
}

describe("shared conversions", () => {
  test("DB-15.9 the conversion file matches every pair with SQL Server", () => {
    expect(conversionsWithSqlserver).toHaveLength(8);
    const text = fixtureText();
    if (isWritingFixtures) {
      writeFileSync(conversionFile, text);
    }
    expect(readFileSync(conversionFile, "utf8")).toBe(text);
    expect(JSON.parse(text)).toEqual(conversionsWithSqlserver);
  });
});
