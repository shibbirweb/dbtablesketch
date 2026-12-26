// DB-15.7: SQL Server's own SQL writer. No test here runs a server; the text is checked against
// Microsoft's Transact-SQL reference and by importing it back. The Rust core gives the same bytes
// (the export fixtures `sqlserver-hard-cases` and `sql-import/sqlserver-scripts-*`).
import type { Column, Diagram, Table } from "@dbtablesketch/core-protocol";
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import adventureworksScript from "../import/sql/fixtures/sqlserver-scripts/adventureworks.sql?raw";
import generatedScript from "../import/sql/fixtures/sqlserver-scripts/generate-scripts.sql?raw";
import { detectSqlDialect } from "../import/sql/sql-importer";
import { createTypescriptCore } from "../index";
import hardCasesExportFile from "../../../../../../../packages/core-protocol/fixtures/export/sqlserver-hard-cases.json?raw";
import identityScript from "../../../../../../../packages/core-protocol/fixtures/identity-columns/round-trip.sql?raw";
import onlineShopFile from "../../../../../../../packages/core-protocol/fixtures/online-shop/sqlserver.dbts.json?raw";
import { columnOf, tableOf, typeOf } from "./sqlite-hard-cases";
import { sqlserverHardCases } from "./sqlserver-hard-cases";

const everyOption = {
  include_records: true,
  include_drop_statements: true,
  include_comments: true,
  wrap_in_transaction: true,
};

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** The diagram the bytes open as, and its SQL. */
async function openAndExport(
  bytes: ArrayBuffer,
  options: Record<string, unknown> = {},
): Promise<{ diagram: Diagram; sql: string }> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes, name: "Diagram" });
  const saved = await client.request("serialize", { format: "dbtablesketch" });
  const exported = await client.request("export", { format: "sql", scope: "all", options });
  client.close();
  return {
    diagram: JSON.parse(new TextDecoder().decode(saved.bytes)) as Diagram,
    sql: new TextDecoder().decode(exported.bytes),
  };
}

/**
 * The schema with each id replaced by the path of names to its object. The indexes of a table are
 * sorted by name, since its keys are written in the table and its other indexes after it.
 */
function schemaByNames({ schema }: Diagram): unknown {
  const names = new Map<string, string>();
  for (const { id, name } of schema.schemas) {
    names.set(id, `schema ${name}`);
  }
  for (const table of schema.tables) {
    const tablePath = `${names.get(table.schema_id ?? "") ?? "no schema"}, table ${table.name}`;
    names.set(table.id, tablePath);
    for (const column of table.columns) {
      names.set(column.id, `${tablePath}, column ${column.name}`);
    }
  }
  const indexText = (index: unknown) => JSON.stringify(index);
  const tables = schema.tables.map((table) => ({
    ...table,
    indexes: table.indexes
      .map((index) => ({ ...index, id: "" }))
      .sort((first, second) => (indexText(first.name) < indexText(second.name) ? -1 : 1)),
  }));
  return JSON.parse(
    JSON.stringify({ ...schema, tables }, (key, value: unknown) => {
      if (key === "id") {
        return undefined;
      }
      return typeof value === "string" ? (names.get(value) ?? value) : value;
    }),
  );
}

function diagramOf(tables: Table[]): Diagram {
  const diagram = sqlserverHardCases();
  const { schema } = diagram;
  return { ...diagram, schema: { ...schema, schemas: [], enums: [], tables, relationships: [] } };
}

/** The lines of the columns in a table with these ones and an id. */
async function columnLines(columns: Column[]): Promise<string[]> {
  const table = tableOf("t", { columns });
  const { sql } = await openAndExport(encodeDocument(diagramOf([table])));
  return sql
    .split("\n")
    .filter((line) => line.startsWith("  ["))
    .map((line) => line.trim().replace(/,$/, ""));
}

describe("SQL Server SQL export", () => {
  test("DB-15.7 every object is written the way SQL Server takes it", async () => {
    const { sql } = await openAndExport(encodeDocument(sqlserverHardCases()), everyOption);
    // The whole text, which the Rust core gives too.
    const [everyOptionExport] = JSON.parse(hardCasesExportFile) as { text: string }[];
    expect(sql).toBe(everyOptionExport!.text);
    for (const written of [
      "  [id] bigint IDENTITY(1000,10) NOT NULL CHECK ([id] > 0),",
      "-- The column ticket does not count, since SQL Server counts in only one column of a table\n",
      "  [is_open] bit NOT NULL DEFAULT 1,",
      "  [lent_at] datetime2 NOT NULL DEFAULT (sysdatetime()),",
      "[status] nvarchar(255) NOT NULL DEFAULT N'it''s late' CHECK ([status] IN (N'out', N'it''s late')),",
      // SQL Server takes one check in a column, so the others are the table's.
      "  CONSTRAINT [status_filled] CHECK ([status] <> N''),\n  CHECK ([fee] >= 0),\n  CHECK ([fee] < 100),",
      // SQL Server takes one null in a unique key, so the rows with null stay out of it.
      "CREATE UNIQUE INDEX [loans_receipt_unique] ON [lending].[loans] ([receipt]) WHERE [receipt] IS NOT NULL;",
      // A foreign key names this one, and it cannot name a filtered index.
      "  [badge] int NULL UNIQUE,",
      "CREATE INDEX [by ]] date] ON [lending].[loans] ([lent_at] DESC, [code]);",
      "ON DELETE NO ACTION ON UPDATE CASCADE;",
      "SET IDENTITY_INSERT [lending].[loans] ON;\nINSERT INTO",
      "@level1name = N'loans', @level2type = N'INDEX', @level2name = N'by ] date';",
    ]) {
      expect(sql).toContain(written);
    }
    expect(sql).not.toMatch(/RESTRICT|TRUE|FALSE|UNSIGNED|COMMENT ON/);
    // A schema is made alone in its batch.
    const batches = sql.split(/^GO$/m).map((batch) => batch.trim());
    expect(batches).toContain("CREATE SCHEMA [lending];");
    expect(batches).toContain("CREATE SCHEMA [odd ]] name];");
  });

  test("DB-15.7 the export imports back with the same schema", async () => {
    for (const [name, bytes] of [
      ["hard cases", encodeDocument(sqlserverHardCases())],
      ["AdventureWorks", bytesOf(adventureworksScript)],
      ["Generate Scripts", bytesOf(generatedScript)],
      ["online shop", bytesOf(onlineShopFile)],
    ] as const) {
      const source = await openAndExport(bytes, everyOption);
      expect(detectSqlDialect(source.sql), name).toBe("sqlserver");
      // What a script cannot say (an enum, a row, a color) is gone from the first import on.
      const first = await openAndExport(bytesOf(source.sql), everyOption);
      expect(detectSqlDialect(first.sql), name).toBe("sqlserver");
      const second = await openAndExport(bytesOf(first.sql), everyOption);
      expect(second.diagram.dialect, name).toBe("sqlserver");
      expect(schemaByNames(second.diagram), name).toEqual(schemaByNames(first.diagram));
      expect(second.sql, name).toBe(first.sql);
    }
  });

  test("DB-15.7 an imported script loses nothing in its own export", async () => {
    for (const script of [adventureworksScript, generatedScript]) {
      const source = await openAndExport(bytesOf(script));
      // Full-text indexes are left out with a `--` line, since they need a catalog of the server.
      for (const table of source.diagram.schema.tables) {
        table.indexes = table.indexes.filter((index) => index.method !== "fulltext");
      }
      const again = await openAndExport(bytesOf(source.sql));
      expect(schemaByNames(again.diagram)).toEqual(schemaByNames(source.diagram));
    }
  });

  test("CO-07.5 the seed and increment of a script come back in its export", async () => {
    const { diagram, sql } = await openAndExport(bytesOf(identityScript));
    expect(sql).toBe(identityScript);
    const columns = diagram.schema.tables.flatMap((table) => table.columns);
    expect(
      columns.filter((column) => column.auto_increment).map(({ identity }) => identity),
    ).toEqual([
      { seed: 100, increment: 5 },
      { seed: -1, increment: -2 },
      { seed: 1, increment: 1 },
    ]);
  });

  test("CO-07.5 a file's column with only an identity is exported with it", async () => {
    const identity = { seed: 100, increment: 5 };
    expect(await columnLines([columnOf("t.id", typeOf("int"), { identity })])).toEqual([
      "[id] int IDENTITY(100,5) NOT NULL",
    ]);
  });

  test("DB-15.7 a counting column is an identity where its type may be one", async () => {
    const counting = { auto_increment: true, primary_key: true };
    for (const [type, identity, written] of [
      [typeOf("int"), null, "int IDENTITY(1,1) NOT NULL"],
      [typeOf("tinyint"), { seed: -5, increment: -1 }, "tinyint IDENTITY(-5,-1) NOT NULL"],
      [typeOf("decimal"), null, "decimal IDENTITY(1,1) NOT NULL"],
      [typeOf("numeric", [18, 0]), null, "numeric(18, 0) IDENTITY(1,1) NOT NULL"],
      [typeOf("decimal", [18, 2]), null, "decimal(18, 2) NOT NULL"],
      [typeOf("uniqueidentifier"), null, "uniqueidentifier NOT NULL"],
    ] as const) {
      expect(await columnLines([columnOf("t.id", type, { ...counting, identity })])).toEqual([
        `[id] ${written}`,
      ]);
    }
  });

  test("DB-15.7 a type name is in brackets only when SQL Server cannot read it", async () => {
    const names = ["double precision", "sales.Phone", "my-type", "left", "two words", "json"];
    const columns = names.map((name, position) => columnOf(`t.c${position}`, typeOf(name)));
    expect(await columnLines(columns)).toEqual([
      "[c0] double precision NOT NULL",
      "[c1] sales.Phone NOT NULL",
      "[c2] [my-type] NOT NULL",
      "[c3] [left] NOT NULL",
      "[c4] [two words] NOT NULL",
      "[c5] json NOT NULL",
    ]);
  });

  test("DB-15.7 one INSERT has at most 1,000 rows", async () => {
    const table = tableOf("t", {
      columns: [columnOf("t.id", typeOf("int"), { primary_key: true, auto_increment: true })],
      records: { columns: ["t.id"], rows: Array.from({ length: 2001 }, (_, row) => [row]) },
    });
    const { sql } = await openAndExport(encodeDocument(diagramOf([table])), {
      include_records: true,
    });
    const rowCounts = sql
      .split("INSERT INTO [t] ([id]) VALUES\n")
      .slice(1)
      .map((insert) => insert.split("\n").filter((line) => line.startsWith("  (")).length);
    expect(rowCounts).toEqual([1000, 1000, 1]);
    expect(sql.match(/IDENTITY_INSERT \[t\] (ON|OFF);/g)).toHaveLength(2);
  });

  test("DB-15.7 a unique index that only leaves out its own nulls imports as a unique key", async () => {
    const { diagram } = await openAndExport(
      bytesOf(`CREATE TABLE [t] ([a] int NULL, [b] int NULL, [c] int NOT NULL);
GO
CREATE UNIQUE INDEX [one] ON [t] ([a]) WHERE ([a] IS NOT NULL);
CREATE UNIQUE INDEX [both] ON [t] ([a], [b]) WHERE [a] IS NOT NULL AND [b] IS NOT NULL;
CREATE UNIQUE INDEX [required] ON [t] ([a], [c]) WHERE [a] IS NOT NULL WITH (FILLFACTOR = 80);
CREATE UNIQUE INDEX [one of two] ON [t] ([b], [a]) WHERE [a] IS NOT NULL;
CREATE UNIQUE INDEX [another column] ON [t] ([c], [a]) WHERE [a] IS NOT NULL AND [b] IS NOT NULL;
CREATE UNIQUE INDEX [a value] ON [t] ([c], [b]) WHERE [b] IS NOT NULL AND [c] > 0;
`),
    );
    const [table] = diagram.schema.tables;
    expect(table!.columns.map((column) => column.unique)).toEqual([true, false, false]);
    expect(table!.indexes.map(({ name, kind }) => [name, kind])).toEqual([
      ["both", "unique"],
      ["required", "unique"],
      ["one of two", "index"],
      ["another column", "index"],
      ["a value", "index"],
    ]);
  });
});
