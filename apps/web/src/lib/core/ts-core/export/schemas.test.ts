// Tables in several schemas from a script to the diagram, back to SQL and through a dialect without
// schemas (DB-09.4 to DB-09.7). The Rust core's test (crates/dbtablesketch-core/tests/schema_fixtures.rs)
// reads the same files; ./sql-on-databases.test.ts runs the exported SQL.
import { readFileSync, writeFileSync } from "node:fs";

import type { Diagram, Dialect, Id } from "@dbtablesketch/core-protocol";
import { decodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import {
  schemaFixtureDialects,
  schemaFixtureFile,
  schemaFixtureScript,
  type SchemaFixtureDialect,
} from "./schema-fixtures";

const isWritingFixtures = process.env.WRITE_SCHEMA_FIXTURES === "1";
const schemaIssueCodes = ["duplicate_table_name", "schema_not_exported"];

/** The schemas, the tables and the foreign keys by name; null is the default schema. */
function namesOf({ schema }: Diagram) {
  const schemaNameOf = (schemaId: Id | null) =>
    schema.schemas.find(({ id }) => id === schemaId)?.name ?? null;
  const placeOf = (tableId: Id) => {
    const table = schema.tables.find(({ id }) => id === tableId)!;
    return { schema: schemaNameOf(table.schema_id), table: table.name };
  };
  return {
    schemas: schema.schemas.map(({ name }) => name),
    tables: schema.tables.map(({ id }) => placeOf(id)),
    foreign_keys: schema.relationships.map(({ from, to }) => ({
      from: placeOf(from.table_id),
      to: placeOf(to.table_id),
    })),
  };
}

async function openedScript(dialect: SchemaFixtureDialect) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  const bytes = new TextEncoder().encode(schemaFixtureScript(dialect)).buffer as ArrayBuffer;
  await client.request("open", { bytes, name: "shop.sql" });
  const savedDiagram = async () =>
    decodeDocument((await client.request("serialize", { format: "dbtablesketch" })).bytes);
  const exportedSql = async () => {
    const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
    return new TextDecoder().decode(exported.bytes);
  };
  const changeDialect = (newDialect: Dialect) =>
    client.request("apply", {
      label: "Change dialect",
      merge_key: null,
      ops: [{ op: "dialect.change", dialect: newDialect }],
    });
  const schemaIssues = async () => {
    const { errors, warnings } = await client.request("validate", {});
    return [...errors, ...warnings]
      .filter(({ code }) => schemaIssueCodes.includes(code))
      .map(({ code, message }) => ({ code, message }));
  };
  return { client, savedDiagram, exportedSql, changeDialect, schemaIssues };
}

describe("tables in several schemas", () => {
  test.each(schemaFixtureDialects)(
    "DB-09.5 DB-09.6 DB-09.7 the schemas of a %s script are read, written and kept through MySQL",
    async (dialect) => {
      const core = await openedScript(dialect);
      const imported = await core.savedDiagram();
      expect(imported.dialect).toBe(dialect);
      const found = {
        ...namesOf(imported),
        exported_sql: await core.exportedSql(),
        issues_on_mysql: [] as { code: string; message: string }[],
        exported_sql_on_mysql: "",
      };
      await core.changeDialect("mysql");
      expect(namesOf(await core.savedDiagram())).toEqual(namesOf(imported));
      found.issues_on_mysql = await core.schemaIssues();
      found.exported_sql_on_mysql = await core.exportedSql();
      const file = schemaFixtureFile(`${dialect}.json`);
      if (isWritingFixtures) {
        writeFileSync(file, `${JSON.stringify(found, null, 2)}\n`);
      }
      expect(found).toEqual(JSON.parse(readFileSync(file, "utf8")));

      await core.changeDialect(dialect);
      expect(namesOf(await core.savedDiagram())).toEqual(namesOf(imported));
      expect(await core.schemaIssues()).toEqual([]);
      core.client.close();
    },
  );

  test("DB-09.5 a foreign key goes to the table of its schema and default names have none", async () => {
    const core = await openedScript("postgresql");
    const { schemas, tables, foreign_keys: foreignKeys } = namesOf(await core.savedDiagram());
    expect(schemas).toEqual(["core", "sales", "Core"]);
    expect(tables).toEqual([
      { schema: null, table: "users" },
      { schema: "core", table: "users" },
      { schema: "Core", table: "users" },
      { schema: "sales", table: "orders" },
    ]);
    expect(foreignKeys.map(({ to }) => to.schema)).toEqual(["core", null, "Core"]);
    core.client.close();
  });

  test("DB-09.4 DB-09.7 one name in two schemas is an error only in a dialect without schemas", async () => {
    const core = await openedScript("sqlserver");
    expect(await core.schemaIssues()).toEqual([]);
    for (const dialect of ["mysql", "mariadb", "sqlite"] as const) {
      await core.changeDialect(dialect);
      const codes = (await core.schemaIssues()).map(({ code }) => code);
      expect(codes, dialect).toEqual([
        "duplicate_table_name",
        "schema_not_exported",
        "schema_not_exported",
        "schema_not_exported",
      ]);
      expect(await core.exportedSql(), dialect).not.toMatch(/CREATE SCHEMA|core|sales/i);
    }
    core.client.close();
  });
});
