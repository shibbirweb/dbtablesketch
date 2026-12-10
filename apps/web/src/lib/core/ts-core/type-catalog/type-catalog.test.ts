// The type catalog per dialect (DB-06.1), read with `catalog.get` through messages.
import type { CatalogType, Dialect, TypeAttribute, TypeFamily } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";

const typeFamilies = Object.keys({
  integer: true,
  decimal: true,
  float: true,
  string: true,
  text: true,
  binary: true,
  boolean: true,
  date_time: true,
  json: true,
  uuid: true,
  enum: true,
  set: true,
  spatial: true,
  network: true,
  other: true,
} satisfies Record<TypeFamily, true>);

const typeAttributes = Object.keys({
  unsigned: true,
  auto_increment: true,
  identity: true,
  array: true,
  values: true,
} satisfies Record<TypeAttribute, true>);

const dialectsWithCatalogs: Dialect[] = ["mysql", "postgresql"];

async function catalogTypes(dialect: Dialect): Promise<CatalogType[]> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  const catalog = await client.request("catalog.get", { dialect });
  client.close();
  return catalog.types;
}

/** What is wrong with one catalog entry, empty when it has every field DB-06.1 asks for. */
function catalogTypeProblems(catalogType: CatalogType): string[] {
  const problems: string[] = [];
  if (typeof catalogType.name !== "string" || catalogType.name === "") {
    problems.push("no name");
  }
  if (
    !Array.isArray(catalogType.aliases) ||
    catalogType.aliases.some((alias) => typeof alias !== "string" || alias === "")
  ) {
    problems.push(`aliases ${JSON.stringify(catalogType.aliases)}`);
  }
  if (!Array.isArray(catalogType.params)) {
    problems.push("no params list");
  }
  for (const param of catalogType.params ?? []) {
    const hasDefault = param.default === null || typeof param.default === "number";
    if (typeof param.name !== "string" || typeof param.required !== "boolean" || !hasDefault) {
      problems.push(`param ${JSON.stringify(param)}`);
    }
  }
  if (!typeFamilies.includes(catalogType.family)) {
    problems.push(`family ${catalogType.family}`);
  }
  if (
    !Array.isArray(catalogType.supports) ||
    catalogType.supports.some((attribute) => !typeAttributes.includes(attribute))
  ) {
    problems.push(`supports ${JSON.stringify(catalogType.supports)}`);
  }
  return problems;
}

describe("type catalog", () => {
  test("DB-06.1 every catalog type has its name, aliases, params with defaults, family and attributes", async () => {
    for (const dialect of dialectsWithCatalogs) {
      const types = await catalogTypes(dialect);
      expect(types.length, dialect).toBeGreaterThan(20);
      for (const catalogType of types) {
        expect(catalogTypeProblems(catalogType), `${dialect} ${catalogType.name}`).toEqual([]);
      }
      const names = types.flatMap((catalogType) => [catalogType.name, ...catalogType.aliases]);
      expect(new Set(names).size, `${dialect} names and aliases are unique`).toBe(names.length);
    }
    // Params come with their defaults, filled in when a type is picked without one (CO-18.1).
    const postgresqlTypes = await catalogTypes("postgresql");
    expect(postgresqlTypes.find((catalogType) => catalogType.name === "decimal")?.params).toEqual([
      { name: "precision", required: false, default: 10 },
      { name: "scale", required: false, default: 2 },
    ]);
    const mysqlTypes = await catalogTypes("mysql");
    expect(mysqlTypes.find((catalogType) => catalogType.name === "varchar")).toMatchObject({
      aliases: ["character varying"],
      params: [{ name: "length", required: true, default: 255 }],
      family: "string",
      supports: [],
    });
    expect(mysqlTypes.find((catalogType) => catalogType.name === "bigint")).toMatchObject({
      family: "integer",
      supports: ["unsigned", "auto_increment"],
    });
  });
});
