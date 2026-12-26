// DB-15.7: what SQL Server makes of the exported SQL beyond taking it (./sql-on-databases.test.ts
// runs every fixture), and DB-15.8: it refuses the foreign keys the Issues panel lists, and no
// others. Runs on the SQL Server of CI's `sql` job; without it every test is skipped.
import { readFileSync } from "node:fs";

import type { Diagram, Relationship } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import {
  clientCommand,
  databaseContainer,
  databaseDialect,
  databaseName,
  runInContainer,
  type ProgramRun,
} from "./database-under-test";
import { columnOf, relationshipOf, tableOf, typeOf } from "./sqlite-hard-cases";
import { sqlserverHardCases } from "./sqlserver-hard-cases";

const hasSqlServer = databaseContainer !== "" && databaseDialect === "sqlserver";

function runScript(script: string): ProgramRun {
  return runInContainer(clientCommand("sqlserver"), script);
}

function inFreshDatabase(freshDatabaseName: string, sql: string): string {
  return `CREATE DATABASE ${freshDatabaseName};\nGO\nUSE ${freshDatabaseName};\nGO\n${sql}`;
}

/** The exported SQL, and whether the Issues panel lists a cascading foreign key. */
async function exportedSqlOf(diagram: Diagram, options: Record<string, boolean> = {}) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(diagram), name: diagram.name });
  const { errors } = await client.request("validate", {});
  const exported = await client.request("export", { format: "sql", scope: "all", options });
  client.close();
  return {
    sql: new TextDecoder().decode(exported.bytes),
    hasCascadeIssue: errors.some(({ code }) => code === "multiple_cascade_paths"),
  };
}

/** The lines a query of texts gives, each marked so the client's own lines are left out. */
function linesOf(database: string, query: string): string[] {
  const result = runScript(
    `USE ${database};\nGO\nSET NOCOUNT ON;\nSELECT CONCAT(N'found: ', line) FROM (${query}) AS lines (line) ORDER BY line;\nGO\n`,
  );
  expect(result.exitCode, result.output).toBe(0);
  return result.output
    .split("\n")
    .filter((line) => line.startsWith("found: "))
    .map((line) => line.slice("found: ".length).trim());
}

describe("SQL export on SQL Server", () => {
  test.skipIf(!hasSqlServer)(
    `DB-15.7 the hard cases run twice make every object as the diagram has it on ${databaseName}`,
    async () => {
      const { sql } = await exportedSqlOf(sqlserverHardCases(), {
        include_records: true,
        include_drop_statements: true,
        include_comments: true,
        wrap_in_transaction: true,
      });
      const result = runScript(
        inFreshDatabase(
          "hard_cases_objects",
          `${sql}\n${sql}\nIF @@TRANCOUNT <> 0 THROW 50000, N'A transaction is still open', 1;\nGO\n`,
        ),
      );
      expect(result.exitCode, result.output).toBe(0);

      const foundIn = (query: string) => linesOf("hard_cases_objects", query);
      expect({
        comments: foundIn(
          "SELECT CONCAT(class_desc, N' ', COUNT(*)) FROM sys.extended_properties WHERE name = N'MS_Description' GROUP BY class_desc",
        ),
        counters: foundIn(
          "SELECT CONCAT(name, N' ', CONVERT(int, seed_value), N' ', CONVERT(int, increment_value), N' ', CONVERT(int, last_value)) FROM sys.identity_columns WHERE OBJECTPROPERTY(object_id, 'IsUserTable') = 1",
        ),
        filteredIndexes: foundIn(
          "SELECT CONCAT(name, N' ', filter_definition) FROM sys.indexes WHERE has_filter = 1",
        ),
        spatialIndexes: foundIn("SELECT name FROM sys.spatial_indexes"),
        descendingKeys: foundIn(
          "SELECT CONCAT(i.name, N' ', c.key_ordinal) FROM sys.indexes i JOIN sys.index_columns c ON c.object_id = i.object_id AND c.index_id = i.index_id WHERE c.is_descending_key = 1 AND OBJECTPROPERTY(i.object_id, 'IsUserTable') = 1",
        ),
        nullDefault: foundIn(
          "SELECT d.definition FROM sys.default_constraints d JOIN sys.columns c ON c.object_id = d.parent_object_id AND c.column_id = d.parent_column_id WHERE c.name = N'returned_at'",
        ),
        foreignKeys: foundIn(
          "SELECT CONCAT(OBJECT_NAME(parent_object_id), N' ', OBJECT_NAME(referenced_object_id), N' ', delete_referential_action_desc, N' ', update_referential_action_desc) FROM sys.foreign_keys",
        ),
      }).toEqual({
        comments: ["INDEX 2", "OBJECT_OR_COLUMN 6", "SCHEMA 1"],
        counters: ["id 1000 10 1010", "serial 1 1 2"],
        filteredIndexes: [
          "loans_receipt_unique ([receipt] IS NOT NULL)",
          "one_per_day ([member_id] IS NOT NULL AND [returned_at] IS NOT NULL)",
        ],
        spatialIndexes: ["by_home"],
        descendingKeys: ["by ] date 1", "one_per_day 2", "one_per_shelf 2", "shelves_key 2"],
        nullDefault: ["(NULL)"],
        foreignKeys: [
          "loans loans NO_ACTION NO_ACTION",
          "loans members SET_NULL NO_ACTION",
          "loans shelves NO_ACTION CASCADE",
          "members rooms NO_ACTION NO_ACTION",
          "rooms members NO_ACTION NO_ACTION",
          "shelves rooms NO_ACTION NO_ACTION",
        ],
      });
    },
    60_000,
  );

  test.skipIf(!hasSqlServer)(
    `DB-15.7 a script in a transaction that fails leaves nothing behind on ${databaseName}`,
    async () => {
      const { sql } = await exportedSqlOf(sqlserverHardCases(), { wrap_in_transaction: true });
      const failingSql = sql.replace("COMMIT;", "SELECT 1 / 0;\nGO\nCOMMIT;");
      expect(failingSql).not.toBe(sql);
      const result = runScript(inFreshDatabase("failed_script", failingSql));
      expect(result.exitCode).toBe(1);
      expect(result.output).toContain("Divide by zero");
      expect(linesOf("failed_script", "SELECT name FROM sys.tables")).toEqual([]);
      expect(
        linesOf("failed_script", "SELECT name FROM sys.schemas WHERE name = N'lending'"),
      ).toEqual([]);
    },
    60_000,
  );
});

describe("identity columns on SQL Server", () => {
  test.skipIf(!hasSqlServer)(
    `CO-07.5 the exported identities count from their seed by their increment on ${databaseName}`,
    async () => {
      const script = readFileSync(
        new URL(
          "../../../../../../../packages/core-protocol/fixtures/identity-columns/round-trip.sql",
          import.meta.url,
        ),
        "utf8",
      );
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      const bytes = new TextEncoder().encode(script).buffer as ArrayBuffer;
      await client.request("open", { bytes, name: "Diagram" });
      const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
      client.close();
      const sql = new TextDecoder().decode(exported.bytes);
      const result = runScript(inFreshDatabase("identity_columns", sql));
      expect(result.exitCode, result.output).toBe(0);
      expect(
        linesOf(
          "identity_columns",
          "SELECT CONCAT(OBJECT_NAME(object_id), N' ', name, N' ', CONVERT(int, seed_value), N' ', CONVERT(int, increment_value)) FROM sys.identity_columns WHERE OBJECTPROPERTY(object_id, 'IsUserTable') = 1",
        ),
      ).toEqual(["orders id 100 5", "returns number -1 -2", "visits id 1 1"]);
    },
    60_000,
  );
});

type CascadingKey = [
  from: string,
  to: string,
  onDelete: Relationship["on_delete"],
  onUpdate?: Relationship["on_update"],
];

/** Tables named by the keys between them, each key with a column of its own that may be null. */
function diagramWithKeys(keys: readonly CascadingKey[]): Diagram {
  const diagram = blogDiagram();
  const tableNames = [...new Set(keys.flatMap(([from, to]) => [to, from]))];
  return {
    ...diagram,
    dialect: "sqlserver",
    schema: {
      ...diagram.schema,
      enums: [],
      groups: [],
      tables: tableNames.map((tableName) =>
        tableOf(tableName, {
          columns: [
            columnOf(`${tableName}.id`, typeOf("int"), { primary_key: true }),
            ...keys.flatMap(([from], position) =>
              from === tableName
                ? [columnOf(`${tableName}.key_${position}`, typeOf("int"), { nullable: true })]
                : [],
            ),
          ],
        }),
      ),
      relationships: keys.map(([from, to, onDelete, onUpdate], position) =>
        relationshipOf(`r-${position}`, [`${from}.key_${position}`], [`${to}.id`], {
          on_delete: onDelete,
          on_update: onUpdate ?? null,
        }),
      ),
    },
    layout: { ...diagram.layout, tables: {} },
  };
}

const keysByCase: Record<string, CascadingKey[]> = {
  "two keys that cascade": [
    ["orders", "users", "cascade"],
    ["orders", "users", "cascade"],
  ],
  "a key that cascades and one without an action": [
    ["orders", "users", "cascade"],
    ["orders", "users", "no_action"],
  ],
  "two keys that set null": [
    ["orders", "users", "set_null"],
    ["orders", "users", "set_null"],
  ],
  "two keys that set the default": [
    ["orders", "users", "set_default"],
    ["orders", "users", "set_default"],
  ],
  "set null above cascade": [
    ["teams", "companies", "set_null"],
    ["desks", "teams", "cascade"],
    ["desks", "companies", "cascade"],
  ],
  "cascade above set null": [
    ["teams", "companies", "cascade"],
    ["desks", "teams", "set_null"],
    ["desks", "companies", "cascade"],
  ],
  "set null twice in a row": [
    ["teams", "companies", "set_null"],
    ["desks", "teams", "set_null"],
    ["desks", "companies", "set_null"],
  ],
  "a circle of deletes": [
    ["books", "authors", "cascade"],
    ["authors", "books", "cascade"],
  ],
  "a circle of set null": [
    ["books", "authors", "set_null"],
    ["authors", "books", "set_null"],
  ],
  "a circle of updates only": [
    ["books", "authors", null, "cascade"],
    ["authors", "books", null, "cascade"],
  ],
  "a table that sets itself null": [["categories", "categories", "set_null"]],
  "a table that updates itself": [["categories", "categories", null, "cascade"]],
  "two paths of updates only": [
    ["orders", "users", null, "cascade"],
    ["orders", "users", null, "cascade"],
  ],
  "one key for deletes and one for updates": [
    ["orders", "users", "cascade", null],
    ["orders", "users", null, "cascade"],
  ],
  "a circle of a delete and an update": [
    ["books", "authors", "cascade", null],
    ["authors", "books", null, "cascade"],
  ],
  "set default above cascade": [
    ["teams", "companies", "set_default"],
    ["desks", "teams", "cascade"],
    ["desks", "companies", "cascade"],
  ],
  "a circle of set default": [
    ["books", "authors", "set_default"],
    ["authors", "books", "set_default"],
  ],
  "updates that set null above updates that cascade": [
    ["teams", "companies", null, "set_null"],
    ["desks", "teams", null, "cascade"],
    ["desks", "companies", null, "cascade"],
  ],
  "a circle of updates that set null": [
    ["books", "authors", null, "set_null"],
    ["authors", "books", null, "set_null"],
  ],
  "a delete that sets null above an update that cascades": [
    ["teams", "companies", "set_null", null],
    ["desks", "teams", null, "cascade"],
    ["desks", "companies", "cascade", null],
  ],
  "set null above cascade, added last": [
    ["desks", "teams", "cascade"],
    ["desks", "companies", "cascade"],
    ["teams", "companies", "set_null"],
  ],
  "cascade above set null, added last": [
    ["desks", "teams", "set_null"],
    ["desks", "companies", "cascade"],
    ["teams", "companies", "cascade"],
  ],
  "a circle that cascades and then sets null": [
    ["books", "authors", "cascade"],
    ["authors", "books", "set_null"],
  ],
  "a circle that changes how it goes on": [
    ["authors", "pages", "cascade"],
    ["pages", "books", null, "cascade"],
    ["books", "authors", "set_null"],
  ],
  "a circle that sets null and then cascades": [
    ["books", "authors", "set_null"],
    ["authors", "books", "cascade"],
  ],
};

describe("cascading foreign keys on SQL Server", () => {
  test.skipIf(!hasSqlServer)(
    `DB-15.8 the Issues panel lists the cascading keys ${databaseName} refuses and no others`,
    async () => {
      const refusedByRule: Record<string, boolean> = {};
      const refusedByServer: Record<string, boolean> = {};
      for (const [position, [caseName, keys]] of Object.entries(keysByCase).entries()) {
        const { sql, hasCascadeIssue } = await exportedSqlOf(diagramWithKeys(keys));
        const result = runScript(inFreshDatabase(`cascades_${position}`, sql));
        if (result.exitCode !== 0) {
          expect(result.output, caseName).toContain("Msg 1785");
        }
        refusedByRule[caseName] = hasCascadeIssue;
        refusedByServer[caseName] = result.exitCode !== 0;
      }
      expect(refusedByRule).toEqual(refusedByServer);
    },
    120_000,
  );
});
