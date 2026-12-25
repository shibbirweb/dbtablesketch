// DB-15.4 to DB-15.6: scripts of SQL Server and Azure SQL (`sql/fixtures/sqlserver-scripts/`, see the
// README there) are detected and import with their tables, keys, indexes, defaults and comments. The
// expected counts were counted from the scripts, not taken from the importer.
import type { Column, Diagram, Dialect, Table } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import adventureworksScript from "./sql/fixtures/sqlserver-scripts/adventureworks.sql?raw";
import azureScript from "./sql/fixtures/sqlserver-scripts/azure-sql.sql?raw";
import chinookScript from "./sql/fixtures/sqlserver-scripts/chinook.sql?raw";
import generatedScript from "./sql/fixtures/sqlserver-scripts/generate-scripts.sql?raw";
import { splitStatements } from "./sql/sql-statements";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** Imports a script into a new SQL Server diagram, its dialect detected unless given. */
async function importBytes(bytes: ArrayBuffer, dialect?: Dialect) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("new", { name: "Library", dialect: "sqlserver" });
  const parsed = await client.request("import.parse", { bytes, dialect });
  await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
  const serialized = await client.request("serialize", { format: "dbtablesketch" });
  const diagram = JSON.parse(new TextDecoder().decode(serialized.bytes)) as Diagram;
  const issues = await client.request("validate", {});
  client.close();
  const issueCodes = [...issues.errors, ...issues.warnings].map((issue) => issue.code);
  return { parsed, diagram, issueCodes };
}

const importScript = (sql: string, dialect?: Dialect) => importBytes(bytesOf(sql), dialect);

/** Imports SQL as SQL Server's, whatever it looks like. */
const importSmall = (sql: string) => importScript(sql, "sqlserver");

function tableOf(diagram: Diagram, tableName: string): Table {
  return diagram.schema.tables.find((candidate) => candidate.name === tableName)!;
}

function columnOf(diagram: Diagram, tableName: string, columnName: string): Column {
  return tableOf(diagram, tableName).columns.find((candidate) => candidate.name === columnName)!;
}

function schemaNameOf(diagram: Diagram, table: Table): string | null {
  return diagram.schema.schemas.find((schema) => schema.id === table.schema_id)?.name ?? null;
}

/** How many skipped statements start with each of these words. */
function skippedStarts(skipped: readonly { statement: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { statement } of skipped) {
    const start = /^(?:(?:CREATE|ALTER|BULK) (?:XML |PRIMARY |FULLTEXT )?)?\w+/.exec(statement)![0];
    counts[start] = (counts[start] ?? 0) + 1;
  }
  return counts;
}

describe("whole scripts", () => {
  test("DB-15.4 DB-15.6 Microsoft's AdventureWorks script imports with every table, key and comment", async () => {
    const { parsed, diagram, issueCodes } = await importScript(adventureworksScript);
    expect(parsed.dialect).toBe("sqlserver");
    // 23 keys and 7 unique indexes of several columns, 36 plain indexes and 3 full-text ones; the 50
    // unique indexes of one column are the column's flag.
    expect(parsed.stats).toEqual({
      tables: 71,
      columns: 486,
      relationships: 90,
      indexes: 69,
      groups: 0,
      notes: 0,
    });
    const { tables, schemas } = diagram.schema;
    const columns = tables.flatMap((table) => table.columns);
    expect(schemas.map((schema) => schema.name)).toEqual([
      "HumanResources",
      "Person",
      "Production",
      "Purchasing",
      "Sales",
    ]);
    expect(schemas.every((schema) => schema.comment !== "")).toBe(true);
    expect(tables.filter((table) => table.comment !== "")).toHaveLength(69);
    expect(columns.filter((column) => column.comment !== "")).toHaveLength(461);
    expect(columns.filter((column) => column.unique)).toHaveLength(50);
    expect(columns.filter((column) => column.identity)).toHaveLength(39);
    expect(columns.filter((column) => column.default)).toHaveLength(152);
    expect(tables.flatMap((table) => table.checks)).toHaveLength(89);
    const hasKey = (table: Table) =>
      table.columns.some((column) => column.primary_key) ||
      table.indexes.some((index) => index.kind === "primary");
    expect(tables.every(hasKey)).toBe(true);

    expect(columnOf(diagram, "Person", "FirstName")).toMatchObject({
      type: { name: "nvarchar", params: [50] },
      nullable: false,
    });
    expect(columnOf(diagram, "Person", "MiddleName").nullable).toBe(true);
    expect(columnOf(diagram, "Address", "ModifiedDate").default).toEqual({
      kind: "expression",
      value: "GETDATE()",
    });
    expect(skippedStarts(parsed.skipped)).toEqual({
      EXEC: 2,
      "CREATE TRIGGER": 11,
      "CREATE PROCEDURE": 10,
      "CREATE FUNCTION": 11,
      "CREATE XML SCHEMA": 6,
      "ALTER XML SCHEMA": 3,
      "BULK INSERT": 68,
      INSERT: 1,
      "CREATE PRIMARY XML": 5,
      "CREATE XML INDEX": 3,
      "CREATE FULLTEXT CATALOG": 1,
      "CREATE VIEW": 20,
      // The two indexes of views.
      "CREATE UNIQUE": 2,
    });
    const warningsLike = (pattern: RegExp) =>
      parsed.warnings.filter((warning) => pattern.test(warning.message));
    expect(warningsLike(/^Type \w+ is not kept; its columns are imported as /)).toHaveLength(6);
    expect(warningsLike(/ is computed from .* of type sql_variant, /)).toHaveLength(10);
    expect(warningsLike(/: the XML schema .* is not kept$/)).toHaveLength(6);
    expect(warningsLike(/^Index .*: INCLUDE \(.*\) is not kept$/)).toHaveLength(1);
    expect(parsed.warnings).toHaveLength(23);
    expect(issueCodes).not.toContain("unknown_type");
  });

  test("DB-15.4 DB-15.6 the Chinook script imports with its rows skipped", async () => {
    const { parsed, issueCodes } = await importScript(chinookScript);
    expect(parsed.dialect).toBe("sqlserver");
    expect(parsed.stats).toEqual({
      tables: 11,
      columns: 64,
      relationships: 11,
      indexes: 12,
      groups: 0,
      notes: 0,
    });
    expect(skippedStarts(parsed.skipped)).toEqual({ INSERT: 24 });
    expect(parsed.warnings).toEqual([]);
    expect(issueCodes).not.toContain("unknown_type");
  });

  test("DB-15.4 a script as Generate Scripts writes it imports with everything it holds", async () => {
    const { parsed, diagram, issueCodes } = await importScript(generatedScript);
    expect(parsed.dialect).toBe("sqlserver");
    expect(parsed.stats).toMatchObject({ tables: 3, columns: 27, relationships: 2, indexes: 2 });
    expect(
      diagram.schema.tables.map((table) => [schemaNameOf(diagram, table), table.name]),
    ).toEqual([
      [null, "Books"],
      ["Lending", "Members"],
      ["Lending", "Loans"],
    ]);

    expect(columnOf(diagram, "Books", "Id")).toMatchObject({
      type: { name: "int", params: [] },
      nullable: false,
      primary_key: true,
      auto_increment: true,
      identity: { seed: 1, increment: 1 },
    });
    expect(columnOf(diagram, "Members", "Id").identity).toEqual({ seed: 1000, increment: 10 });
    expect(columnOf(diagram, "Books", "Isbn").unique).toBe(true);
    // A unique index of the rows with an email, which is what a unique key means elsewhere.
    expect(columnOf(diagram, "Members", "Email").unique).toBe(true);
    expect(columnOf(diagram, "Books", "Summary")).toMatchObject({
      type: { name: "nvarchar", params: ["max"] },
      nullable: true,
    });
    expect(columnOf(diagram, "Books", "a ] b; -- GO").type).toMatchObject({ name: "int" });
    expect(columnOf(diagram, "Books", "Shelf").type).toMatchObject({ name: "sql_variant" });
    expect(columnOf(diagram, "Books", "AddedOn").type).toMatchObject({ name: "date" });
    // The script's own type, and the server's name for nvarchar(128).
    expect(columnOf(diagram, "Members", "OtherPhone")).toMatchObject({
      type: { name: "varchar", params: [25] },
      nullable: true,
    });
    expect(columnOf(diagram, "Members", "LoginName").type).toMatchObject({
      name: "nvarchar",
      params: [128],
    });

    expect(
      [
        ["Books", "IsLent"],
        ["Books", "AddedAt"],
        ["Books", "RowGuid"],
        ["Loans", "Fee"],
        ["Loans", "State"],
      ].map(([tableName, columnName]) => columnOf(diagram, tableName!, columnName!).default),
    ).toEqual([
      { kind: "number", value: 0 },
      { kind: "expression", value: "sysdatetime()" },
      { kind: "expression", value: "newsequentialid()" },
      { kind: "number", value: -1.5 },
      { kind: "string", value: "open" },
    ]);

    const loans = tableOf(diagram, "Loans");
    expect(loans.indexes.map(({ kind, name, parts }) => [kind, name, parts.length])).toEqual([
      ["primary", "PK_Loans", 3],
      ["index", "IX_Loans_BookId", 2],
    ]);
    expect(loans.indexes[0]!.parts[2]!.order).toBe("desc");
    expect(loans.checks.map(({ name, expression }) => [name, expression])).toEqual([
      ["CK_Loans_DueOn", "[DueOn]>=CONVERT([date],[LentAt])"],
      [null, "[State]='returned' OR [State]='open'"],
    ]);
    expect(
      diagram.schema.relationships.map((relationship) => [
        relationship.name,
        relationship.on_delete,
        relationship.on_update,
      ]),
    ).toEqual([
      ["FK_Loans_Books", null, "cascade"],
      ["FK_Loans_Members", "cascade", null],
    ]);

    expect(diagram.schema.schemas[0]!.comment).toBe("Everything about lending");
    expect(tableOf(diagram, "Books").comment).toBe("The library's books");
    expect(columnOf(diagram, "Books", "Isbn").comment).toBe(
      "As printed on the back,\nwithout dashes",
    );

    expect(skippedStarts(parsed.skipped)).toEqual({
      "CREATE USER": 1,
      // The table type.
      "CREATE TYPE": 1,
      "CREATE FUNCTION": 1,
      "CREATE VIEW": 1,
      INSERT: 1,
      "CREATE PROCEDURE": 1,
      "CREATE TRIGGER": 1,
    });
    expect(parsed.warnings).toEqual([
      {
        line: 10,
        message: "Type PhoneNumber is not kept; its columns are imported as varchar(25)",
      },
      {
        line: 47,
        message:
          "Column Books.Shelf is computed from (left([Title],(1))); it is imported as a plain column of type sql_variant, since the script does not write its type",
      },
      {
        line: 48,
        message:
          "Column Books.AddedOn is computed from (CONVERT([date],[AddedAt])); it is imported as a plain column",
      },
      { line: 126, message: "Index IX_Loans_BookId: INCLUDE (Fee) is not kept" },
    ]);
    expect(issueCodes).not.toContain("unknown_type");
  });

  test("DB-15.5 an Azure SQL script imports as SQL Server", async () => {
    const { parsed, diagram } = await importScript(azureScript);
    expect(parsed.dialect).toBe("sqlserver");
    expect(parsed.stats).toMatchObject({ tables: 2, columns: 10, relationships: 1, indexes: 1 });
    expect(columnOf(diagram, "customers", "email").unique).toBe(true);
    expect(columnOf(diagram, "customers", "created_at")).toMatchObject({
      type: { name: "datetimeoffset", params: [7] },
      default: { kind: "expression", value: "sysdatetimeoffset()" },
    });
    expect(columnOf(diagram, "orders", "valid_from")).toMatchObject({
      type: { name: "datetime2", params: [7] },
      nullable: false,
    });
    expect(tableOf(diagram, "orders").comment).toBe("One row for each order");
    expect(diagram.schema.relationships[0]).toMatchObject({
      name: "FK_orders_customers",
      on_delete: "cascade",
    });
    expect(parsed.skipped).toEqual([]);
    expect(parsed.warnings).toEqual([
      {
        line: 40,
        message:
          "PERIOD FOR SYSTEM_TIME ([valid_from], [valid_to]) on orders is not supported and was left out",
      },
    ]);
  });

  test("DB-15.4 a script saved as UTF-16 imports as the same one in UTF-8", async () => {
    const expected = await importScript(generatedScript);
    for (const isLittleEndian of [true, false]) {
      const text = `\uFEFF${generatedScript}`;
      const view = new DataView(new ArrayBuffer(text.length * 2));
      for (let index = 0; index < text.length; index += 1) {
        view.setUint16(index * 2, text.charCodeAt(index), isLittleEndian);
      }
      const { parsed } = await importBytes(view.buffer as ArrayBuffer);
      expect(parsed.dialect).toBe("sqlserver");
      expect(parsed.stats).toEqual(expected.parsed.stats);
      expect(parsed.warnings).toEqual(expected.parsed.warnings);
    }
  });
});

describe("batches and statements", () => {
  const linesOf = (sql: string) =>
    splitStatements(sql, "sqlserver").map((statement) => statement.line);

  test("DB-15.4 a GO line ends a statement, in any case, with a count or a comment", () => {
    expect(linesOf("SELECT 1\nGO\nSELECT 2\n  go 5\nSELECT 3\r\nGo -- done\r\nSELECT 4")).toEqual([
      1, 3, 5, 7,
    ]);
    // Not alone on its line, in a text, in a comment and in a longer word.
    expect(linesOf("SELECT 1 AS\ngo, 2\nFROM a")).toEqual([1]);
    expect(linesOf("SELECT 'a\nGO\nb'")).toEqual([1]);
    expect(linesOf("SELECT 1 /* a /* b */\nGO\n*/ + 1")).toEqual([1]);
    expect(linesOf("SELECT 1 +\nGOAL")).toEqual([1]);
  });

  test("DB-15.4 a statement without a semicolon ends before the line that starts the next", () => {
    expect(
      linesOf(
        "CREATE TABLE a (\nid int\n)\nCREATE INDEX i ON a (id)\nSET NOCOUNT ON\nDROP TABLE b",
      ),
    ).toEqual([1, 4, 5, 6]);
  });

  test("DB-15.4 a line that goes on with an ALTER TABLE or a foreign key starts nothing", () => {
    expect(linesOf("ALTER TABLE a\nALTER COLUMN b int\nALTER TABLE a\nDROP CONSTRAINT c")).toEqual([
      1, 3,
    ]);
    expect(
      linesOf("ALTER TABLE a ADD FOREIGN KEY (b) REFERENCES c (d) ON DELETE\nSET NULL"),
    ).toEqual([1]);
  });

  test("DB-15.4 a procedure, function, trigger or view runs to its GO, whatever it holds", () => {
    for (const start of [
      "CREATE PROCEDURE a AS",
      "create or alter proc a as",
      "ALTER FUNCTION a() RETURNS int AS",
      "CREATE TRIGGER a ON b AFTER INSERT AS",
      "CREATE VIEW a AS",
    ]) {
      expect(
        linesOf(`${start}\nSELECT 1;\nCREATE TABLE #b (id int);\nGO\nSELECT 2`),
        start,
      ).toEqual([1, 5]);
    }
  });

  test("DB-15.4 a table made only when it is missing is read, and one that is dropped first", async () => {
    const { parsed, diagram } = await importSmall(`
IF OBJECT_ID('dbo.a') IS NOT NULL DROP TABLE dbo.a;
IF EXISTS (SELECT * FROM sys.foreign_keys WHERE name = 'FK_b')
ALTER TABLE [dbo].[b] DROP CONSTRAINT [FK_b]
GO
IF NOT EXISTS (SELECT * FROM sys.objects WHERE name = 'a')
BEGIN
CREATE TABLE [dbo].[a](
  [id] [int] NOT NULL,
  [size] [int] NULL
)
END
GO
IF COL_LENGTH('a', 'note') IS NULL ALTER TABLE a ADD note nvarchar(20) NULL
IF NOT EXISTS (SELECT * FROM sys.indexes) CREATE INDEX [by size] ON a (size)
ELSE
PRINT 'nothing to do'`);
    expect(tableOf(diagram, "a").columns.map((column) => column.name)).toEqual([
      "id",
      "size",
      "note",
    ]);
    expect(tableOf(diagram, "a").indexes).toHaveLength(1);
    expect([parsed.warnings, parsed.skipped]).toEqual([[], []]);
  });

  test("DB-15.4 session and script settings pass without a line, and what is left out has one", async () => {
    const { parsed } = await importSmall(`:setvar DatabaseName "Shop"
:on error exit
USE [$(DatabaseName)]
GO
SET ANSI_NULLS ON
PRINT N'Creating'
DECLARE @n int
GRANT SELECT ON a TO b
DENY INSERT ON a TO b
ALTER AUTHORIZATION ON a TO b
ALTER DATABASE [Shop] SET RECOVERY SIMPLE
RAISERROR ('stop', 16, 1)
CREATE TABLE #temporary (id int)
INSERT INTO a VALUES (1)
BULK INSERT a FROM 'a.csv'
EXEC sp_rename 'a', 'b'`);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.skipped.map(({ line }) => line)).toEqual([13, 14, 15, 16]);
  });
});

describe("tables, keys and comments", () => {
  test("DB-15.4 a type may have one name or two, several words, and max in any letter case", async () => {
    const { diagram, parsed } = await importSmall(`CREATE TABLE a (
  a [sys].[geography], b [dbo].[int], c NVARCHAR(MAX), d "varbinary"([max]),
  e national character varying (20), f national char(3), g character varying(4), h double precision,
  i binary varying(9), j [other].[Kind](3), k xml(CONTENT dbo.Notes), l sysname
)`);
    expect(tableOf(diagram, "a").columns.map(({ name, type }) => [name, type])).toEqual([
      ["a", { name: "geography", params: [], array_dims: 0 }],
      ["b", { name: "int", params: [], array_dims: 0 }],
      ["c", { name: "nvarchar", params: ["max"], array_dims: 0 }],
      ["d", { name: "varbinary", params: ["max"], array_dims: 0 }],
      ["e", { name: "nvarchar", params: [20], array_dims: 0 }],
      ["f", { name: "nchar", params: [3], array_dims: 0 }],
      ["g", { name: "varchar", params: [4], array_dims: 0 }],
      ["h", { name: "double precision", params: [], array_dims: 0 }],
      ["i", { name: "varbinary", params: [9], array_dims: 0 }],
      ["j", { name: "other.Kind", params: [3], array_dims: 0 }],
      ["k", { name: "xml", params: [], array_dims: 0 }],
      ["l", { name: "nvarchar", params: [128], array_dims: 0 }],
    ]);
    expect(columnOf(diagram, "a", "l").nullable).toBe(false);
    expect(parsed.warnings.map((warning) => warning.message)).toEqual([
      "Column a.k: the XML schema CONTENT dbo.Notes is not kept",
    ]);
  });

  test("DB-15.4 identities keep their seed and increment, and options of storage are read past", async () => {
    const { diagram, parsed } = await importSmall(`CREATE TABLE a (
  id bigint IDENTITY NOT FOR REPLICATION CONSTRAINT pk PRIMARY KEY NONCLUSTERED WITH (FILLFACTOR = 80) ON [PRIMARY],
  down int identity(-1, -2),
  code int UNIQUE CLUSTERED WITH FILLFACTOR = 80,
  secret nvarchar(9) COLLATE Latin1_General_BIN2 MASKED WITH (FUNCTION = 'default()') NULL,
  other int CONSTRAINT fk FOREIGN KEY REFERENCES a (id) ON DELETE SET NULL NOT FOR REPLICATION,
  size int CONSTRAINT df DEFAULT 1 WITH VALUES CONSTRAINT ck CHECK NOT FOR REPLICATION (size > 0),
  number int DEFAULT NEXT VALUE FOR dbo.numbers NOT NULL
)`);
    const { columns } = tableOf(diagram, "a");
    expect(columns.map((column) => column.identity)).toEqual([
      { seed: 1, increment: 1 },
      { seed: -1, increment: -2 },
      ...columns.slice(2).map(() => null),
    ]);
    expect(columns.map((column) => column.nullable)).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      false,
    ]);
    expect(columns[0]!.primary_key).toBe(true);
    expect(columns[2]!.unique).toBe(true);
    expect(columns[5]).toMatchObject({
      default: { kind: "number", value: 1 },
      checks: [{ name: "ck", expression: "size > 0" }],
    });
    expect(columns[6]!.default).toEqual({
      kind: "expression",
      value: "NEXT VALUE FOR dbo.numbers",
    });
    expect(diagram.schema.relationships[0]).toMatchObject({ name: "fk", on_delete: "set_null" });
    expect(parsed.warnings).toEqual([]);
  });

  test("DB-15.4 a computed column takes the type its expression names", async () => {
    const { diagram, parsed } = await importSmall(`CREATE TABLE a (
  b AS CAST(c AS decimal(9, 2)) PERSISTED NOT NULL,
  d AS (CONVERT([bit], c)),
  e AS CONVERT(int, c) + 1,
  f AS (CASE WHEN c IS NOT NULL THEN 1 ELSE 0 END) PERSISTED UNIQUE,
  c int
)`);
    expect(
      tableOf(diagram, "a").columns.map(({ name, type, nullable, unique }) => [
        name,
        "name" in type ? type.name : null,
        nullable,
        unique,
      ]),
    ).toEqual([
      ["b", "decimal", false, false],
      ["d", "bit", true, false],
      ["e", "sql_variant", true, false],
      ["f", "sql_variant", true, true],
      ["c", "int", true, false],
    ]);
    expect(parsed.warnings).toHaveLength(4);
  });

  test("DB-15.4 one ADD of ALTER TABLE brings columns, keys, defaults and checks", async () => {
    const { diagram, parsed } = await importSmall(`CREATE TABLE a (id int NOT NULL, size int)
ALTER TABLE a WITH NOCHECK ADD
  CONSTRAINT pk PRIMARY KEY (id), CONSTRAINT ck CHECK (size > 0),
  note nvarchar(9) NOT NULL, DEFAULT N'x' FOR note, UNIQUE NONCLUSTERED (size, note),
  CONSTRAINT fk FOREIGN KEY (size) REFERENCES a
ALTER TABLE a CHECK CONSTRAINT ALL
ALTER TABLE a ADD DEFAULT 1 FOR missing`);
    const table = tableOf(diagram, "a");
    expect(table.columns.map((column) => [column.name, column.primary_key])).toEqual([
      ["id", true],
      ["size", false],
      ["note", false],
    ]);
    expect(table.columns[2]!.default).toEqual({ kind: "string", value: "x" });
    expect(table.checks).toHaveLength(1);
    expect(table.indexes.map((index) => [index.kind, index.parts.length])).toEqual([["unique", 2]]);
    expect(diagram.schema.relationships).toHaveLength(1);
    expect(parsed.warnings).toEqual([
      {
        line: 7,
        message: "Default on a names column missing, which does not exist; it was not imported",
      },
    ]);
  });

  test("DB-15.4 indexes of every spelling are read, in the table too", async () => {
    const { diagram, parsed } = await importSmall(`CREATE TABLE a (
  b int, c int, place geometry,
  INDEX i1 (b DESC), INDEX i2 UNIQUE NONCLUSTERED (b, c) WHERE c > 0 WITH (FILLFACTOR = 80)
)
CREATE UNIQUE CLUSTERED INDEX i3 ON a (c, b) WITH (DROP_EXISTING = OFF) ON [PRIMARY]
CREATE NONCLUSTERED INDEX i4 ON a (c) INCLUDE (b) WHERE (b > 0) ON [PRIMARY]
CREATE SPATIAL INDEX i5 ON a (place) USING GEOMETRY_GRID WITH (BOUNDING_BOX = (0, 0, 9, 9))
CREATE CLUSTERED COLUMNSTORE INDEX i6 ON a`);
    expect(
      tableOf(diagram, "a").indexes.map(({ name, kind, method, parts }) => [
        name,
        kind,
        method,
        parts.length,
      ]),
    ).toEqual([
      ["i1", "index", null, 1],
      ["i2", "index", null, 2],
      ["i3", "unique", null, 2],
      ["i4", "index", null, 1],
      ["i5", "index", "spatial", 1],
    ]);
    expect(parsed.warnings).toEqual([
      {
        line: 3,
        message: "Index i2 is unique only for rows where c > 0; it was imported as a plain index",
      },
      { line: 6, message: "Index i4: INCLUDE (b) is not kept" },
      {
        line: 6,
        message: "Index i4 only covers rows where (b > 0); it was imported for every row",
      },
    ]);
    expect(parsed.skipped.map((skipped) => skipped.line)).toEqual([8]);
  });

  test("DB-15.4 comments are read by position and by name, and those of other objects passed over", async () => {
    const { diagram, parsed } = await importSmall(`CREATE SCHEMA s
GO
CREATE TABLE s.a (b int, c int)
EXECUTE sp_addextendedproperty 'MS_Description', 'By position', 'user', s, 'table', a, NULL, NULL
EXEC [Shop].[sys].[sp_addextendedproperty] @level0name = [s], @level0type = N'SCHEMA', @value = N'By name', @name = N'MS_Description', @level1type = N'TABLE', @level1name = [a], @level2type = N'COLUMN', @level2name = N'b'
EXEC sys.sp_addextendedproperty N'MS_Description', N'The schema', N'SCHEMA', N's'
EXEC sys.sp_addextendedproperty N'MS_Description', N'The database'
EXEC sys.sp_addextendedproperty N'MS_Description', N'An index', N'SCHEMA', N's', N'TABLE', N'a', N'INDEX', N'i'
EXEC sys.sp_addextendedproperty N'Version', N'2', N'SCHEMA', N's', N'TABLE', N'a'
EXEC sys.sp_addextendedproperty N'MS_Description', @comment, N'SCHEMA', N's', N'TABLE', N'a'
EXEC sys.sp_addextendedproperty N'MS_Description', N'No column', N'SCHEMA', N's', N'TABLE', N'a', N'COLUMN', N'z'
EXEC sys.sp_addextendedproperty N'MS_Description', N'No table', N'SCHEMA', N's', N'TABLE', N'z'`);
    expect(diagram.schema.schemas[0]!.comment).toBe("The schema");
    expect(tableOf(diagram, "a").comment).toBe("By position");
    expect(columnOf(diagram, "a", "b").comment).toBe("By name");
    expect(parsed.skipped.map((skipped) => skipped.line)).toEqual([10]);
    expect(parsed.warnings).toEqual([
      { line: 11, message: "sp_addextendedproperty names column a.z, which does not exist" },
      {
        line: 12,
        message:
          "sp_addextendedproperty refers to table s.z, which is not defined; it was not imported",
      },
    ]);
  });
});
