// `dialect.change` to and from SQL Server (DB-15.9): types go through their family, text becomes
// `nvarchar`, enums a check of their values, and the default functions are written its way.
import type {
  CatalogType,
  Column,
  ColumnType,
  Diagram,
  Dialect,
} from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { columnTypeText } from "../column-type-text";
import { findCatalogType, takesAnyTypeName, typeCatalog } from "../type-catalog";
import { sqliteAffinity } from "../type-catalog/sqlite-affinity";
import {
  changeDialect,
  convertTypes,
  diagramWithTypes,
  documentOf,
  named,
  openCore,
  reportedTypes,
  usersColumns,
} from "./dialect-change-session";

const otherDialects: Dialect[] = ["mysql", "mariadb", "postgresql", "sqlite"];

const expression = (value: string) => ({ kind: "expression" as const, value });

const typeTexts = (types: ColumnType[]) => types.map((type) => columnTypeText(type, new Map()));

/** Every type of a dialect as a column would name it, by its name and its aliases. */
const writtenTypesOf = (dialect: Dialect) =>
  typeCatalog(dialect).types.flatMap((catalogType) =>
    [catalogType.name, ...catalogType.aliases].map((name) => ({ name, catalogType })),
  );

/** The SQL Server types that hold a family's values. */
const sqlserverTypesOfFamily: Record<CatalogType["family"], string[]> = {
  integer: ["smallint", "int", "bigint"],
  boolean: ["bit"],
  decimal: ["decimal", "money"],
  float: ["real", "float"],
  string: ["nvarchar", "nchar"],
  text: ["nvarchar"],
  json: ["nvarchar"],
  uuid: ["uniqueidentifier"],
  network: ["nvarchar"],
  enum: ["nvarchar"],
  set: ["nvarchar"],
  binary: ["binary", "varbinary"],
  spatial: ["geometry", "geography"],
  date_time: ["date", "time", "datetime2", "datetimeoffset"],
  other: ["nvarchar", "xml"],
};

/** Types whose family says less than their name does. */
const sqlserverTypeExceptions: Record<string, string[]> = {
  interval: ["nvarchar"],
  year: ["smallint"],
  bit: ["bit"],
  varbit: ["nvarchar"],
};

/** What each SQL Server type becomes, bare: in MySQL (MariaDB), PostgreSQL and SQLite. */
const sqlserverTypesElsewhere: Record<string, [string, string, string]> = {
  tinyint: ["smallint", "smallint", "smallint"],
  smallint: ["smallint", "smallint", "smallint"],
  int: ["int", "integer", "int"],
  bigint: ["bigint", "bigint", "bigint"],
  decimal: ["decimal(18,0)", "decimal(18,0)", "decimal(18,0)"],
  bit: ["boolean", "boolean", "boolean"],
  money: ["decimal(19,4)", "decimal(19,4)", "decimal(19,4)"],
  smallmoney: ["decimal(10,4)", "decimal(10,4)", "decimal(10,4)"],
  float: ["double", "double precision", "double"],
  real: ["float", "real", "real"],
  nvarchar: ["varchar(1)", "varchar(1)", "varchar(1)"],
  varchar: ["varchar(1)", "varchar(1)", "varchar(1)"],
  nchar: ["char", "char", "char"],
  char: ["char", "char", "char"],
  date: ["date", "date", "date"],
  time: ["time", "time", "time"],
  datetime2: ["datetime", "timestamp", "datetime"],
  datetimeoffset: ["datetime", "timestamptz", "datetime"],
  datetime: ["datetime", "timestamp", "datetime"],
  smalldatetime: ["datetime", "timestamp", "datetime"],
  uniqueidentifier: ["char(36)", "uuid", "text"],
  varbinary: ["varbinary(1)", "bytea", "blob"],
  binary: ["binary", "bytea", "blob"],
  xml: ["longtext", "xml", "text"],
  text: ["longtext", "text", "text"],
  ntext: ["longtext", "text", "text"],
  image: ["longblob", "bytea", "blob"],
  rowversion: ["binary(8)", "bytea", "blob"],
  sql_variant: ["text", "text", "text"],
  hierarchyid: ["text", "text", "text"],
  geometry: ["geometry", "geometry", "blob"],
  geography: ["geometry", "geography", "blob"],
  json: ["json", "jsonb", "text"],
  vector: ["vector", "text", "blob"],
};

describe("dialect.change to SQL Server", () => {
  test.each(otherDialects)(
    "DB-15.9 every %s type and alias becomes a SQL Server type of a fitting family",
    async (dialect) => {
      const writtenTypes = writtenTypesOf(dialect);
      const { types } = await convertTypes(
        dialect,
        "sqlserver",
        writtenTypes.map(({ name }) => named(name)),
      );
      const unsuitable = types.flatMap((type, position) => {
        const { name, catalogType } = writtenTypes[position]!;
        const suitable =
          sqlserverTypeExceptions[catalogType.name] ?? sqlserverTypesOfFamily[catalogType.family];
        return "name" in type &&
          findCatalogType("sqlserver", type.name)?.name === type.name &&
          suitable.includes(type.name)
          ? []
          : [`${name} became ${columnTypeText(type, new Map())}`];
      });
      expect(unsuitable).toEqual([]);
    },
  );

  test("DB-15.9 PostgreSQL's types become their SQL Server counterparts and the rest is listed", async () => {
    const { types, applied, document } = await convertTypes("postgresql", "sqlserver", [
      named("boolean"),
      named("uuid"),
      named("text"),
      named("timestamp", [3]),
      named("timestamptz"),
      named("jsonb"),
      named("json"),
      named("varchar", [80]),
      named("varchar"),
      named("numeric", [8, 2]),
      named("numeric"),
      named("bytea"),
      named("text", [], 1),
      named("citext"),
      named("geography", ["Point", 4326]),
    ]);
    expect(document.dialect).toBe("sqlserver");
    expect(typeTexts(types)).toEqual([
      "bit",
      "uniqueidentifier",
      "nvarchar(max)",
      "datetime2(3)",
      "datetimeoffset",
      "nvarchar(max)",
      "nvarchar(max)",
      "nvarchar(80)",
      "nvarchar(max)",
      "decimal(8,2)",
      "decimal(38,10)",
      "varbinary(max)",
      "nvarchar(max)",
      "citext",
      "geography",
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["jsonb", "nvarchar(max)"],
      ["json", "nvarchar(max)"],
      ["numeric", "decimal(38,10)"],
      ["text[]", "nvarchar(max)"],
      ["citext", "citext"],
      ["geography(Point,4326)", "geography"],
    ]);
  });

  test("DB-15.9 MySQL's names that mean something else in SQL Server are read as MySQL means them", async () => {
    const { types, applied } = await convertTypes("mysql", "sqlserver", [
      named("tinyint"),
      named("tinyint", [1]),
      named("int", [11]),
      named("float"),
      named("float", [53]),
      named("real"),
      named("timestamp", [6]),
      named("datetime", [6]),
      named("bit"),
      named("bit", [8]),
      named("char", [36]),
      named("decimal"),
      named("binary", [16]),
      named("longblob"),
      named("year"),
    ]);
    expect(typeTexts(types)).toEqual([
      "smallint",
      "bit",
      "int",
      "real",
      "float",
      "float",
      "datetime2(6)",
      "datetime2(6)",
      "bit",
      "bigint",
      "uniqueidentifier",
      "decimal(10,0)",
      "binary(16)",
      "varbinary(max)",
      "smallint",
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["tinyint(1)", "bit"],
      ["timestamp(6)", "datetime2(6)"],
      ["bit(8)", "bigint"],
      ["char(36)", "uniqueidentifier"],
      ["year", "smallint"],
    ]);
  });

  test("DB-15.9 a length or precision over SQL Server's limit becomes max or the limit", async () => {
    const { types, applied } = await convertTypes("mysql", "sqlserver", [
      named("varchar", [4000]),
      named("varchar", [5000]),
      named("varchar", ["5000"]),
      named("varbinary", [8000]),
      named("varbinary", [8001]),
      named("char", [5000]),
      named("decimal", [38, 20]),
      named("decimal", [65, 30]),
      named("decimal", [65, 50]),
    ]);
    expect(typeTexts(types)).toEqual([
      "nvarchar(4000)",
      "nvarchar(max)",
      "nvarchar(max)",
      "varbinary(8000)",
      "varbinary(max)",
      "nvarchar(max)",
      "decimal(38,20)",
      "decimal(38,30)",
      "decimal(38,38)",
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["char(5000)", "nvarchar(max)"],
      ["decimal(65,30)", "decimal(38,30)"],
      ["decimal(65,50)", "decimal(38,38)"],
    ]);
  });

  test("DB-15.9 enums become nvarchar with a check of their values, whichever way they were kept", async () => {
    const inlineEnums = diagramWithTypes("mysql", [
      { ...named("enum"), values: ["draft", "it's paid"] },
      { ...named("enum"), values: ["free", "pro"] },
      { ...named("set"), values: ["email", "sms"] },
      { ...named("enum"), values: [] },
    ]);
    // A word SQL Server reserves and SQLite does not.
    usersColumns(inlineEnums)[1]!.name = "plan";
    const namedEnum = diagramWithTypes("postgresql", [
      { enum_id: "e-status", array_dims: 0 },
      { enum_id: "e-status", array_dims: 1 },
    ]);
    namedEnum.schema.enums = [
      {
        id: "e-status",
        schema_id: null,
        name: "order_status",
        values: [
          { name: "draft", comment: "" },
          { name: "it's paid", comment: "" },
        ],
        comment: "",
      },
    ];
    const converted = async (diagram: Diagram) => {
      const client = await openCore(diagram);
      const applied = await changeDialect(client, "sqlserver");
      const document = await documentOf(client);
      client.close();
      const columns = usersColumns(document);
      return {
        types: typeTexts(columns.map((column) => column.type)),
        checks: columns.map((column) => column.checks.map((check) => check.expression)),
        reported: reportedTypes(applied),
        enums: document.schema.enums,
      };
    };
    expect(await converted(inlineEnums)).toEqual({
      types: ["nvarchar(255)", "nvarchar(255)", "nvarchar(max)", "nvarchar(255)"],
      checks: [["column_0 IN ('draft', 'it''s paid')"], [`"plan" IN ('free', 'pro')`], [], []],
      reported: [
        ["enum", "nvarchar(255)"],
        ["enum", "nvarchar(255)"],
        ["set", "nvarchar(max)"],
        ["enum", "nvarchar(255)"],
      ],
      enums: [],
    });
    expect(await converted(namedEnum)).toEqual({
      types: ["nvarchar(255)", "nvarchar(max)"],
      checks: [["column_0 IN ('draft', 'it''s paid')"], []],
      reported: [
        ["order_status", "nvarchar(255)"],
        ["order_status[]", "nvarchar(max)"],
      ],
      enums: [],
    });
  });

  test("DB-15.9 unsigned goes and is listed, and a counting column still counts", async () => {
    const diagram = diagramWithTypes("mysql", [named("int")]);
    Object.assign(usersColumns(diagram)[0]!, { unsigned: true, auto_increment: true });
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "sqlserver");
    expect(usersColumns(await documentOf(client))[0]).toMatchObject({
      type: named("int"),
      unsigned: false,
      auto_increment: true,
    });
    expect(reportedTypes(applied)).toEqual([["int unsigned", "int"]]);
    client.close();
  });

  test("DB-15.9 one undo gives the first schema back", async () => {
    const diagram = diagramWithTypes("mysql", [
      { ...named("enum"), values: ["draft"] },
      named("datetime"),
    ]);
    usersColumns(diagram)[1]!.default = expression("CURRENT_TIMESTAMP");
    const client = await openCore(diagram);
    const before = await documentOf(client);
    await changeDialect(client, "sqlserver");
    expect((await documentOf(client)).schema).not.toEqual(before.schema);
    await client.request("undo", {});
    expect({ ...(await documentOf(client)), meta: null }).toEqual({ ...before, meta: null });
    client.close();
  });
});

describe("dialect.change from SQL Server", () => {
  test.each(otherDialects)(
    "DB-15.9 every SQL Server type and alias becomes the %s type of the table",
    async (dialect) => {
      const writtenTypes = writtenTypesOf("sqlserver");
      const { types } = await convertTypes(
        "sqlserver",
        dialect,
        writtenTypes.map(({ name }) => named(name)),
      );
      const position = { mysql: 0, mariadb: 0, postgresql: 1, sqlite: 2, sqlserver: 0 }[dialect];
      const expected = writtenTypes.map(({ catalogType }) =>
        dialect === "mariadb" && catalogType.name === "uniqueidentifier"
          ? "uuid"
          : sqlserverTypesElsewhere[catalogType.name]?.[position],
      );
      const withAliases = typeTexts(types).map((text, index) =>
        // An alias the dialect knows by itself stays (`double precision`).
        text === writtenTypes[index]!.name && expected[index] !== text
          ? findCatalogType(dialect, text)?.name
          : text,
      );
      expect(withAliases).toEqual(expected);
      for (const type of types) {
        const name = "name" in type ? type.name : "";
        expect(
          takesAnyTypeName(dialect)
            ? sqliteAffinity(name) !== undefined
            : findCatalogType(dialect, name) !== undefined,
          name,
        ).toBe(true);
      }
    },
  );

  test("DB-15.9 lengths, max in any letter case and precisions fit the other dialect", async () => {
    const sqlserverTypes = [
      named("nvarchar", ["max"]),
      named("nvarchar", ["MAX"]),
      named("varchar", ["max"]),
      named("nvarchar", [80]),
      named("nchar", [10]),
      named("nchar", [300]),
      named("varbinary", ["max"]),
      named("varbinary", [32]),
      named("binary", [16]),
      named("binary", [300]),
      named("datetime2", [3]),
      named("datetime2", [7]),
      named("datetimeoffset", [7]),
      named("decimal", [12, 3]),
    ];
    const inMysql = await convertTypes("sqlserver", "mysql", sqlserverTypes);
    expect(typeTexts(inMysql.types)).toEqual([
      "longtext",
      "longtext",
      "longtext",
      "varchar(80)",
      "char(10)",
      "varchar(300)",
      "longblob",
      "varbinary(32)",
      "binary(16)",
      "varbinary(300)",
      "datetime(3)",
      "datetime(6)",
      "datetime(6)",
      "decimal(12,3)",
    ]);
    expect(reportedTypes(inMysql.applied)).toEqual([
      ["nchar(300)", "varchar(300)"],
      ["binary(300)", "varbinary(300)"],
      ["datetime2(7)", "datetime(6)"],
      ["datetimeoffset(7)", "datetime(6)"],
    ]);
    const inPostgresql = await convertTypes("sqlserver", "postgresql", sqlserverTypes);
    expect(typeTexts(inPostgresql.types)).toEqual([
      "text",
      "text",
      "text",
      "varchar(80)",
      "char(10)",
      "char(300)",
      "bytea",
      "bytea",
      "bytea",
      "bytea",
      "timestamp(3)",
      "timestamp(6)",
      "timestamptz(6)",
      "decimal(12,3)",
    ]);
  });

  test("DB-15.9 rowversion, hierarchyid and sql_variant have no exact match anywhere", async () => {
    for (const dialect of otherDialects) {
      const { applied } = await convertTypes("sqlserver", dialect, [
        named("rowversion"),
        named("timestamp"),
        named("hierarchyid"),
        named("sql_variant"),
        named("int"),
      ]);
      expect(
        reportedTypes(applied)?.map(([oldType]) => oldType),
        dialect,
      ).toEqual(["rowversion", "timestamp", "hierarchyid", "sql_variant"]);
    }
  });

  test("DB-15.9 PostgreSQL to SQL Server and back keeps uuid, timestamptz, boolean and text", async () => {
    const postgresqlTypes = [
      named("uuid"),
      named("timestamptz"),
      named("timestamp", [3]),
      named("boolean"),
      named("text"),
      named("varchar", [80]),
      named("integer"),
      named("double precision"),
      named("real"),
      named("bytea"),
    ];
    const diagram = diagramWithTypes("postgresql", postgresqlTypes);
    const client = await openCore(diagram);
    expect(reportedTypes(await changeDialect(client, "sqlserver"))).toEqual([]);
    expect(reportedTypes(await changeDialect(client, "postgresql"))).toEqual([]);
    expect(usersColumns(await documentOf(client)).map((column) => column.type)).toEqual(
      postgresqlTypes,
    );
    client.close();
  });

  test("DB-15.9 SQL Server to SQLite keeps only a whole integer key counting", async () => {
    const diagram = diagramWithTypes("sqlserver", [named("bigint"), named("int")]);
    diagram.schema.tables[0]!.indexes = [];
    const [key, counter] = usersColumns(diagram) as [Column, Column];
    Object.assign(key, { primary_key: true, auto_increment: true });
    Object.assign(counter, { primary_key: false, auto_increment: true });
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "sqlite");
    const columns = usersColumns(await documentOf(client));
    expect(columns.map((column) => [column.type, column.auto_increment])).toEqual([
      [named("integer"), true],
      [named("int"), false],
    ]);
    expect(reportedTypes(applied)).toEqual([["int auto_increment", "int"]]);
    client.close();
  });
});

describe("default functions to and from SQL Server", () => {
  /** What the default of a column of this type becomes after each switch in turn. */
  async function defaultAfter(
    from: Dialect,
    type: ColumnType,
    written: string,
    dialects: Dialect[],
  ) {
    const diagram = diagramWithTypes(from, [type]);
    usersColumns(diagram)[0]!.default = expression(written);
    const client = await openCore(diagram);
    const texts: string[] = [];
    for (const dialect of dialects) {
      await changeDialect(client, dialect);
      const value = usersColumns(await documentOf(client))[0]!.default;
      texts.push(value?.kind === "expression" ? value.value : "");
    }
    client.close();
    return texts;
  }

  test.each<[Dialect, ColumnType, string, string, string]>([
    ["postgresql", named("timestamp"), "now()", "sysdatetime()", "now()"],
    ["postgresql", named("timestamptz"), "now()", "sysdatetimeoffset()", "now()"],
    ["postgresql", named("timestamptz"), "CURRENT_TIMESTAMP(3)", "sysdatetimeoffset()", "now()"],
    ["postgresql", named("uuid"), "gen_random_uuid()", "newid()", "gen_random_uuid()"],
    ["postgresql", named("date"), "CURRENT_DATE", "cast(sysdatetime() as date)", "CURRENT_DATE"],
    ["mysql", named("datetime"), "CURRENT_TIMESTAMP(6)", "sysdatetime()", "CURRENT_TIMESTAMP"],
    ["mysql", named("char", [36]), "uuid()", "newid()", "uuid()"],
    ["mysql", named("time"), "curtime()", "cast(sysdatetime() as time)", "CURRENT_TIME"],
    ["mariadb", named("datetime"), "current_timestamp()", "sysdatetime()", "CURRENT_TIMESTAMP"],
    ["mariadb", named("uuid"), "uuid()", "newid()", "uuid()"],
    ["sqlite", named("datetime"), "datetime('now')", "sysdatetime()", "CURRENT_TIMESTAMP"],
    [
      "sqlite",
      named("text"),
      "lower(hex(randomblob(16)))",
      "newid()",
      "lower(hex(randomblob(16)))",
    ],
  ])(
    "DB-15.9 from %s %o, %s becomes %s and %s again",
    async (from, type, written, inSqlserver, back) => {
      expect(await defaultAfter(from, type, written, ["sqlserver", from])).toEqual([
        inSqlserver,
        back,
      ]);
    },
  );

  test("DB-15.9 every SQL Server function for now or a new id is written the other's way", async () => {
    const written = ["getdate()", "SYSDATETIME()", "sysdatetimeoffset()", "newsequentialid()"];
    const expected: [Dialect, string, string][] = [
      ["mysql", "CURRENT_TIMESTAMP", "uuid()"],
      ["mariadb", "CURRENT_TIMESTAMP", "uuid()"],
      ["postgresql", "now()", "gen_random_uuid()"],
      ["sqlite", "CURRENT_TIMESTAMP", "lower(hex(randomblob(16)))"],
    ];
    for (const [dialect, now, newId] of expected) {
      const texts = await Promise.all(
        written.map((text) => defaultAfter("sqlserver", named("datetime2"), text, [dialect])),
      );
      expect(texts.flat(), dialect).toEqual([now, now, now, newId]);
    }
  });
});
