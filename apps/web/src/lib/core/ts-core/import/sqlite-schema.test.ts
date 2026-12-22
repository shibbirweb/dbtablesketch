// DB-10.6 and DB-10.4: the `.schema` output of `sqlite3` (`sql/fixtures/sqlite-schema/`, see the
// README there) is detected as SQLite and imports with its types, keys and auto increment as they
// were. The expected counts were counted by hand from the fixture.
import type { Column, Diagram, Dialect, Table } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import librarySchema from "./sql/fixtures/sqlite-schema/library.sql?raw";
import { detectSqlDialect } from "./sql/sql-importer";
import { splitStatements } from "./sql/sql-statements";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/**
 * Imports SQLite's SQL into a new diagram, its dialect detected unless given: the import log and
 * the diagram it opens as.
 */
async function importSqlite(sql: string, dialect?: Dialect) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("new", { name: "Library", dialect: "sqlite" });
  const parsed = await client.request("import.parse", { bytes: bytesOf(sql), dialect });
  await client.request("import.apply", {
    import_id: parsed.import_id,
    on_conflict: "keep_both",
  });
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  const diagram = JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
  const issues = await client.request("validate", {});
  client.close();
  return { parsed, diagram, issues };
}

function tableOf(diagram: Diagram, tableName: string): Table {
  return diagram.schema.tables.find((candidate) => candidate.name === tableName)!;
}

function columnOf(diagram: Diagram, tableName: string, columnName: string): Column {
  return tableOf(diagram, tableName).columns.find((candidate) => candidate.name === columnName)!;
}

describe("the sqlite3 shell's .schema", () => {
  test("DB-10.6 the .schema output of sqlite3 imports", async () => {
    expect(detectSqlDialect(librarySchema)).toBe("sqlite");
    const { parsed, diagram, issues } = await importSqlite(librarySchema);
    expect(parsed.dialect).toBe("sqlite");
    expect(parsed.stats).toEqual({
      tables: 5,
      columns: 25,
      relationships: 4,
      indexes: 4,
      groups: 0,
      notes: 0,
    });
    expect(diagram.schema.tables.map((table) => table.name)).toEqual([
      "branches",
      "library members",
      "books",
      "loans",
      "loan_events",
    ]);
    expect(columnOf(diagram, "library members", "full name").nullable).toBe(false);
    expect(columnOf(diagram, "books", "price")).toMatchObject({
      type: { name: "decimal", params: [8, 2] },
      default: { kind: "number", value: 0 },
    });
    expect(columnOf(diagram, "books", "weight").type).toMatchObject({ name: "double precision" });
    expect(columnOf(diagram, "loans", "token").default).toEqual({
      kind: "expression",
      value: "lower(hex(randomblob(16)))",
    });

    const nameOf = (tableId: string) =>
      diagram.schema.tables.find((table) => table.id === tableId)!.name;
    expect(
      diagram.schema.relationships.map((relationship) => [
        nameOf(relationship.from.table_id),
        nameOf(relationship.to.table_id),
        relationship.name,
        relationship.on_delete,
        relationship.on_update,
        relationship.kind,
      ]),
    ).toEqual([
      ["library members", "branches", null, "set_null", null, "many_to_one"],
      ["loans", "books", "loans_book", "restrict", "cascade", "many_to_one"],
      ["loans", "library members", null, "cascade", null, "many_to_one"],
      ["loan_events", "loans", null, null, null, "many_to_one"],
    ]);
    expect(
      diagram.schema.tables.flatMap((table) =>
        table.indexes.map((index) => [table.name, index.kind, index.name, index.parts.length]),
      ),
    ).toEqual([
      ["library members", "index", "members_lower_email", 1],
      ["loans", "index", "loans_by_member", 2],
      ["loans", "index", "open loans", 1],
      ["loan_events", "primary", null, 2],
    ]);

    expect(parsed.skipped.map(({ line, statement }) => [line, statement.slice(0, 40)])).toEqual([
      [8, "CREATE TABLE sqlite_sequence(name,seq)"],
      [45, "CREATE VIEW member_loans AS SELECT m.id,"],
      [47, "CREATE TRIGGER loans_log AFTER INSERT ON"],
      [52, "CREATE TABLE sqlite_stat1(tbl,idx,stat)"],
    ]);
    expect(parsed.warnings).toEqual([
      {
        line: 15,
        message:
          "Column library members.notes has no type; it was imported as blob, which SQLite treats the same",
      },
      {
        line: 23,
        message:
          "Column title_length is computed from (length(title)); it is imported as a plain column",
      },
      { line: 25, message: "Table books: WITHOUT ROWID is not kept" },
      { line: 41, message: "Table loan_events: STRICT is not kept" },
      { line: 41, message: "Table loan_events: WITHOUT ROWID is not kept" },
      {
        line: 43,
        message:
          "Index open loans is unique only for rows where token IS NOT NULL; it was imported as a plain index",
      },
    ]);
    expect(
      [...issues.errors, ...issues.warnings].filter((issue) => issue.code === "unknown_type"),
    ).toEqual([]);
  });

  test("DB-10.4 importing keeps auto increment as it was", async () => {
    const { diagram } = await importSqlite(librarySchema);
    const keyOf = (tableName: string) => {
      const { type, primary_key, auto_increment } = columnOf(diagram, tableName, "id");
      return [type, primary_key, auto_increment];
    };
    const integer = { name: "integer", params: [], array_dims: 0 };
    expect(keyOf("branches")).toEqual([integer, true, true]);
    expect(keyOf("loans")).toEqual([integer, true, true]);
    expect(keyOf("library members")).toEqual([integer, true, false]);
  });
});

describe("SQLite's own ways of writing", () => {
  test("DB-10.6 a type is every word before a constraint, and unsigned is part of its name", async () => {
    const { diagram, parsed } = await importSqlite(
      `CREATE TABLE main.sizes (
  a UNSIGNED BIG INT NOT NULL,
  b VARYING CHARACTER(255) DEFAULT "x",
  c character varying (20) COLLATE NOCASE,
  d SERIAL,
  e "Odd Type"(3, 4) CHECK (e > 0),
  key TEXT
);`,
      "sqlite",
    );
    const table = tableOf(diagram, "sizes");
    expect(table.schema_id).toBeNull();
    expect(diagram.schema.schemas).toEqual([]);
    expect(table.columns.map(({ name, type }) => [name, type])).toEqual([
      ["a", { name: "unsigned big int", params: [], array_dims: 0 }],
      ["b", { name: "varying character", params: [255], array_dims: 0 }],
      ["c", { name: "character varying", params: [20], array_dims: 0 }],
      ["d", { name: "serial", params: [], array_dims: 0 }],
      ["e", { name: "odd type", params: [3, 4], array_dims: 0 }],
      ["key", { name: "text", params: [], array_dims: 0 }],
    ]);
    expect(table.columns.map((column) => [column.unsigned, column.auto_increment])).toEqual(
      table.columns.map(() => [false, false]),
    );
    expect(table.columns[1]!.default).toEqual({ kind: "string", value: "x" });
    expect(parsed.warnings).toEqual([]);
  });

  test("DB-10.6 ON CONFLICT is read, not kept and listed, and a key's order is passed over", async () => {
    const { diagram, parsed } = await importSqlite(
      `CREATE TABLE a (
  id INTEGER PRIMARY KEY DESC ON CONFLICT ROLLBACK AUTOINCREMENT,
  code TEXT NOT NULL ON CONFLICT ignore UNIQUE,
  size INT,
  UNIQUE (code, size) ON CONFLICT REPLACE,
  CHECK (size > 0) ON CONFLICT FAIL
);`,
    );
    const table = tableOf(diagram, "a");
    expect(table.columns[0]).toMatchObject({ primary_key: true, auto_increment: true });
    expect(table.columns[1]).toMatchObject({ nullable: false, unique: true });
    expect(table.indexes.map((index) => index.kind)).toEqual(["unique"]);
    expect(table.checks.map((check) => check.expression)).toEqual(["size > 0"]);
    expect(parsed.warnings).toEqual([
      { line: 2, message: "Column a.id: ON CONFLICT ROLLBACK is not kept" },
      { line: 3, message: "Column a.code: ON CONFLICT IGNORE is not kept" },
      { line: 5, message: "a: ON CONFLICT REPLACE is not kept" },
      { line: 6, message: "a: ON CONFLICT FAIL is not kept" },
    ]);
  });

  test("DB-10.6 a .dump's session lines are passed over quietly", async () => {
    const { diagram, parsed } = await importSqlite(
      "PRAGMA foreign_keys=OFF;\nBEGIN TRANSACTION;\nCREATE TABLE a (id INTEGER);\nCOMMIT;",
    );
    expect(diagram.schema.tables).toHaveLength(1);
    expect([parsed.warnings, parsed.skipped]).toEqual([[], []]);
  });
});

describe("splitting SQLite's statements", () => {
  const trigger = `CREATE TEMP TRIGGER t AFTER INSERT ON a BEGIN
  SELECT CASE WHEN new.id > 0 THEN 1 ELSE 0 END;
  INSERT INTO b VALUES ('; END;');
END`;

  test("a trigger is one statement, whatever its body holds", () => {
    const statements = splitStatements(`${trigger};\nSELECT 1;`, "sqlite");
    expect(statements.map((statement) => statement.line)).toEqual([1, 5]);
  });

  test("a name in brackets ends at the first bracket and hides its semicolon", () => {
    const [statement, ...others] = splitStatements("SELECT [a;b], [it's] FROM c;", "sqlite");
    expect(others).toEqual([]);
    expect(
      statement!.tokens.filter((token) => token.kind === "quoted").map((token) => token.value),
    ).toEqual(["a;b", "it's"]);
  });
});
