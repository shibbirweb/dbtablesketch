// `dialect.change` to and from SQLite (DB-10.8): names SQLite reads by affinity stay, the rest go
// through their family, values become checks, and what SQLite has no place for goes and is listed.
import type { CatalogType, Diagram, Dialect, TypeFamily } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { typeCatalog } from "../type-catalog";
import { wordsNeedingQuotes } from "../sqlite-reserved-words";
import { type SqliteAffinity, sqliteAffinity } from "../type-catalog/sqlite-affinity";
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
import { valuesCheckExpression } from "./values-check";

const otherDialects: Dialect[] = ["mysql", "mariadb", "postgresql"];

/** The affinities that hold a family's values as people write them. */
const familyAffinities: Record<TypeFamily, SqliteAffinity[]> = {
  integer: ["integer"],
  boolean: ["numeric"],
  decimal: ["numeric"],
  float: ["real"],
  string: ["text"],
  text: ["text"],
  json: ["text"],
  uuid: ["text"],
  network: ["text"],
  enum: ["text"],
  set: ["text"],
  binary: ["blob", "text"],
  spatial: ["blob", "text"],
  date_time: ["numeric"],
  other: ["text", "blob"],
};

/** Date and time types that hold something else than a moment. */
const dateTimeExceptions: Record<string, SqliteAffinity[]> = {
  interval: ["text"],
  year: ["integer"],
};

const suitableAffinities = (catalogType: CatalogType) =>
  dateTimeExceptions[catalogType.name] ?? familyAffinities[catalogType.family];

const expression = (value: string) => ({ kind: "expression" as const, value });

/** An `order_status` enum with a value that holds a quote. */
const orderStatus: Diagram["schema"]["enums"][number] = {
  id: "e-status",
  schema_id: null,
  name: "order_status",
  values: [
    { name: "draft", comment: "" },
    { name: "it's paid", comment: "" },
  ],
  comment: "",
};

describe("dialect.change to SQLite", () => {
  test.each(otherDialects)(
    "DB-10.8 every %s type and alias becomes a name whose affinity suits its family",
    async (dialect) => {
      const writtenTypes = typeCatalog(dialect).types.flatMap((catalogType) =>
        [catalogType.name, ...catalogType.aliases].map((name) => ({ name, catalogType })),
      );
      expect(writtenTypes.length).toBeGreaterThan(40);
      const { types } = await convertTypes(
        dialect,
        "sqlite",
        writtenTypes.map(({ name }) => named(name)),
      );
      const unsuitable = types.flatMap((type, position) => {
        const { name, catalogType } = writtenTypes[position]!;
        const newName = "name" in type ? type.name : "";
        return suitableAffinities(catalogType).includes(sqliteAffinity(newName))
          ? []
          : [`${name} became ${newName}`];
      });
      expect(unsuitable).toEqual([]);
    },
  );

  test.each(otherDialects)(
    "DB-10.8 from %s, names SQLite reads by affinity stay and are not listed",
    async (dialect) => {
      const keptTypes = [
        named("varchar", [255]),
        named("decimal", [8, 2]),
        named("date"),
        named("datetime"),
        named("timestamp"),
        named("time"),
        named("boolean"),
        named("int"),
        named("tinyint", [1]),
        named("text"),
      ];
      const { types, applied, document } = await convertTypes(dialect, "sqlite", keptTypes);
      expect(document.dialect).toBe("sqlite");
      expect(types).toEqual(keptTypes);
      expect(reportedTypes(applied)).toEqual([]);
    },
  );

  test("DB-10.8 types with another affinity go through their family and are listed", async () => {
    const { types, applied } = await convertTypes("postgresql", "sqlite", [
      named("jsonb"),
      named("uuid"),
      named("timestamptz", [6]),
      named("bytea"),
      named("money"),
      named("point"),
      named("text", [], 1),
      named("integer", [], 2),
    ]);
    expect(types).toEqual([
      named("text"),
      named("text"),
      named("datetime"),
      named("blob"),
      named("numeric"),
      named("text"),
      named("text"),
      named("text"),
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["jsonb", "text"],
      ["uuid", "text"],
      ["timestamptz(6)", "datetime"],
      ["bytea", "blob"],
      ["money", "numeric"],
      ["point", "text"],
      ["text[]", "text"],
      ["integer[][]", "text"],
    ]);
  });

  test("DB-10.8 bit, point and polygon are read as the dialect switched from means them", async () => {
    const writtenTypes = [named("bit", [8]), named("point"), named("polygon")];
    const fromMysql = await convertTypes("mysql", "sqlite", writtenTypes);
    expect(fromMysql.types).toEqual([named("integer"), named("blob"), named("blob")]);
    const fromPostgresql = await convertTypes("postgresql", "sqlite", writtenTypes);
    expect(fromPostgresql.types).toEqual([named("text"), named("text"), named("text")]);
  });

  test("DB-10.8 an enum's values become a check after the checks the column has", async () => {
    const diagram = diagramWithTypes("mysql", [
      { ...named("enum"), values: ["draft", "it's paid"] },
      { ...named("enum"), values: ["asc"] },
      { ...named("set"), values: ["email", "sms"] },
      { ...named("enum"), values: [] },
    ]);
    const [status, order] = usersColumns(diagram);
    status!.name = "status";
    status!.checks = [{ id: "k-own", name: "not_empty", expression: "status <> ''" }];
    order!.name = "order";
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "sqlite");
    const columns = usersColumns(await documentOf(client));
    expect(columns.map((column) => column.type)).toEqual(columns.map(() => named("text")));
    expect(columns.map((column) => column.checks)).toEqual([
      [
        { id: "k-own", name: "not_empty", expression: "status <> ''" },
        { id: expect.any(String), name: null, expression: "status IN ('draft', 'it''s paid')" },
      ],
      [{ id: expect.any(String), name: null, expression: `"order" IN ('asc')` }],
      [],
      [],
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["enum", "text"],
      ["enum", "text"],
      ["set", "text"],
      ["enum", "text"],
    ]);
    client.close();
  });

  test("DB-10.8 a named enum's values become a check on each column using it, not on an array", async () => {
    const diagram = diagramWithTypes("postgresql", [
      { enum_id: "e-status", array_dims: 0 },
      { enum_id: "e-status", array_dims: 1 },
      { enum_id: "e-status", array_dims: 0 },
    ]);
    diagram.schema.enums = [structuredClone(orderStatus)];
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "sqlite");
    const document = await documentOf(client);
    expect(document.schema.enums).toEqual([]);
    expect(usersColumns(document).map((column) => column.type)).toEqual([
      named("text"),
      named("text"),
      named("text"),
    ]);
    expect(
      usersColumns(document).map((column) => column.checks.map((check) => check.expression)),
    ).toEqual([
      ["column_0 IN ('draft', 'it''s paid')"],
      [],
      ["column_2 IN ('draft', 'it''s paid')"],
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["order_status", "text"],
      ["order_status[]", "text"],
      ["order_status", "text"],
    ]);
    client.close();
  });

  test("DB-10.8 a check quotes only the names SQLite cannot read bare", () => {
    const writtenNames = ["Status_2", "current_date", "Order", "2nd", "first name", 'a"b', "état"];
    expect(
      writtenNames.map((name) => valuesCheckExpression(name, ["a"], wordsNeedingQuotes)),
    ).toEqual([
      "Status_2 IN ('a')",
      `"current_date" IN ('a')`,
      `"Order" IN ('a')`,
      `"2nd" IN ('a')`,
      `"first name" IN ('a')`,
      `"a""b" IN ('a')`,
      `"état" IN ('a')`,
    ]);
  });

  test("DB-10.8 unsigned goes and is listed, whatever else changed", async () => {
    const diagram = diagramWithTypes("mysql", [
      named("bigint"),
      named("decimal", [8, 2]),
      named("bit"),
    ]);
    for (const column of usersColumns(diagram)) {
      column.unsigned = true;
    }
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "sqlite");
    const columns = usersColumns(await documentOf(client));
    expect(columns.map((column) => column.unsigned)).toEqual([false, false, false]);
    expect(reportedTypes(applied)).toEqual([
      ["bigint unsigned", "bigint"],
      ["decimal(8,2) unsigned", "decimal(8,2)"],
      ["bit unsigned", "integer"],
    ]);
    client.close();
  });

  /** A MySQL table whose first column counts, its key set by `setKey`, converted to SQLite. */
  async function convertCountingColumn(typeName: string, setKey: (diagram: Diagram) => void) {
    const diagram = diagramWithTypes("mysql", [named(typeName), named("bigint")]);
    diagram.schema.tables[0]!.indexes = [];
    for (const column of usersColumns(diagram)) {
      column.primary_key = false;
    }
    usersColumns(diagram)[0]!.auto_increment = true;
    setKey(diagram);
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "sqlite");
    const [counting] = usersColumns(await documentOf(client));
    client.close();
    return {
      type: counting!.type,
      isCounting: counting!.auto_increment,
      reported: reportedTypes(applied),
    };
  }

  const flagKeys =
    (...positions: number[]) =>
    (diagram: Diagram) => {
      for (const position of positions) {
        usersColumns(diagram)[position]!.primary_key = true;
      }
    };

  const primaryIndex =
    (...columnIds: string[]) =>
    (diagram: Diagram) => {
      diagram.schema.tables[0]!.indexes = [
        {
          id: "i-primary",
          name: null,
          kind: "primary",
          method: null,
          parts: columnIds.map((columnId) => ({ column_id: columnId, order: "asc" })),
          comment: "",
        },
      ];
    };

  test("DB-10.8 a counting column that is the whole key becomes integer, unlisted", async () => {
    const counting = { type: named("integer"), isCounting: true, reported: [] };
    expect(await convertCountingColumn("bigint", flagKeys(0))).toEqual(counting);
    expect(await convertCountingColumn("bigint", primaryIndex("c-0"))).toEqual(counting);
    const unsignedKey = await convertCountingColumn("bigint", (diagram) => {
      flagKeys(0)(diagram);
      usersColumns(diagram)[0]!.unsigned = true;
    });
    expect(unsignedKey).toEqual({ ...counting, reported: [["bigint unsigned", "integer"]] });
  });

  test("DB-10.8 any other counting column stops counting and is listed", async () => {
    const stopped = {
      type: named("bigint"),
      isCounting: false,
      reported: [["bigint auto_increment", "bigint"]],
    };
    expect(await convertCountingColumn("bigint", flagKeys(0, 1))).toEqual(stopped);
    expect(await convertCountingColumn("bigint", primaryIndex("c-0", "c-1"))).toEqual(stopped);
    expect(await convertCountingColumn("bigint", flagKeys(1))).toEqual(stopped);
    expect(await convertCountingColumn("bigint", () => {})).toEqual(stopped);
    expect(await convertCountingColumn("double", flagKeys(0))).toEqual({
      type: named("double"),
      isCounting: false,
      reported: [["double auto_increment", "double"]],
    });
    const unsigned = await convertCountingColumn("bigint", (diagram) => {
      usersColumns(diagram)[0]!.unsigned = true;
    });
    expect(unsigned.reported).toEqual([["bigint unsigned auto_increment", "bigint"]]);
  });

  test("DB-10.8 a serial key becomes integer and stays listed", async () => {
    const diagram = diagramWithTypes("postgresql", [named("bigserial")]);
    diagram.schema.tables[0]!.indexes = [];
    Object.assign(usersColumns(diagram)[0]!, { primary_key: true, auto_increment: true });
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "sqlite");
    expect(usersColumns(await documentOf(client))[0]).toMatchObject({
      type: named("integer"),
      auto_increment: true,
    });
    expect(reportedTypes(applied)).toEqual([["bigserial", "integer"]]);
    client.close();
  });

  test("DB-10.8 a whole number default column type becomes integer", async () => {
    for (const [typeName, expected] of [
      ["bigint", "integer"],
      ["uuid", "text"],
      ["varchar", "varchar"],
    ] as const) {
      const diagram = diagramWithTypes("postgresql", [named("text")]);
      diagram.settings.default_column_type = named(typeName);
      const client = await openCore(diagram);
      await changeDialect(client, "sqlite");
      expect((await documentOf(client)).settings.default_column_type).toEqual(named(expected));
      client.close();
    }
  });

  test("DB-10.8 one undo gives the first schema back, checks and enums included", async () => {
    const diagram = diagramWithTypes("postgresql", [
      { enum_id: "e-status", array_dims: 0 },
      named("bigint"),
      named("uuid"),
    ]);
    diagram.schema.enums = [structuredClone(orderStatus)];
    const [, amount, token] = usersColumns(diagram);
    Object.assign(amount!, { unsigned: true, auto_increment: true });
    token!.default = expression("gen_random_uuid()");
    const client = await openCore(diagram);
    const before = await documentOf(client);
    await changeDialect(client, "sqlite");
    const after = await documentOf(client);
    expect(after.schema).not.toEqual(before.schema);
    await client.request("undo", {});
    expect({ ...(await documentOf(client)), meta: null }).toEqual({ ...before, meta: null });
    await client.request("redo", {});
    expect({ ...(await documentOf(client)), meta: null }).toEqual({ ...after, meta: null });
    client.close();
  });
});

describe("dialect.change from SQLite", () => {
  test("DB-10.8 integer holds 8 bytes and types without parameters get what MySQL needs", async () => {
    const sqliteTypes = [
      named("integer"),
      named("real"),
      named("varchar"),
      named("varchar", [80]),
      named("numeric"),
      named("decimal", [8, 2]),
      named("tinyint", [1]),
      named("text"),
      named("blob"),
      named("datetime"),
    ];
    for (const dialect of ["mysql", "mariadb"] as const) {
      const { types, applied } = await convertTypes("sqlite", dialect, sqliteTypes);
      expect(types).toEqual([
        named("bigint"),
        named("double"),
        named("varchar", [255]),
        named("varchar", [80]),
        named("decimal", [19, 4]),
        named("decimal", [8, 2]),
        named("tinyint", [1]),
        named("text"),
        named("blob"),
        named("datetime"),
      ]);
      expect(reportedTypes(applied)).toEqual([
        ["varchar", "varchar(255)"],
        ["numeric", "decimal(19,4)"],
      ]);
    }
  });

  test("DB-10.8 SQLite's floating point names all become double precision in PostgreSQL", async () => {
    const { types, applied } = await convertTypes("sqlite", "postgresql", [
      named("integer"),
      named("real"),
      named("double"),
      named("float"),
      named("varchar"),
      named("blob"),
      named("datetime"),
    ]);
    expect(types).toEqual([
      named("bigint"),
      named("double precision"),
      named("double precision"),
      named("double precision"),
      named("varchar"),
      named("bytea"),
      named("timestamptz"),
    ]);
    expect(reportedTypes(applied)).toEqual([["datetime", "timestamptz"]]);
  });

  test("DB-10.8 every plain integer name holds 8 bytes, and tinyint(1) stays a boolean", async () => {
    const typeNames = ["int", "smallint", "mediumint", "tinyint", "int2", "int4", "int8"];
    const sqliteTypes = [...typeNames.map((name) => named(name)), named("int", [11])];
    for (const [dialect, booleanType] of [
      ["mysql", named("tinyint", [1])],
      ["mariadb", named("tinyint", [1])],
      ["postgresql", named("boolean")],
    ] as const) {
      const { types } = await convertTypes("sqlite", dialect, [
        ...sqliteTypes,
        named("tinyint", [1]),
      ]);
      expect(types, dialect).toEqual([...sqliteTypes.map(() => named("bigint")), booleanType]);
    }
  });

  test.each([
    { typeName: "int", isUnsigned: false },
    { typeName: "smallint", isUnsigned: true },
    { typeName: "bigint", isUnsigned: false },
  ])(
    "DB-10.8 a foreign key matches its key after MySQL to SQLite and back ($typeName)",
    async ({ typeName, isUnsigned }) => {
      const diagram = blogDiagram();
      diagram.dialect = "mysql";
      const relationship = diagram.schema.relationships[0]!;
      const endColumns = (document: Diagram) =>
        [relationship.from, relationship.to].map((end) =>
          document.schema.tables
            .find((table) => table.id === end.table_id)!
            .columns.find((column) => column.id === end.column_ids[0])!,
        );
      for (const column of endColumns(diagram)) {
        column.type = named(typeName);
        column.unsigned = isUnsigned;
      }
      const target = diagram.schema.tables.find((table) => table.id === relationship.to.table_id)!;
      target.indexes = target.indexes.filter((index) => index.kind !== "primary");
      for (const column of target.columns) {
        column.primary_key = column.id === relationship.to.column_ids[0];
        column.auto_increment = column.primary_key;
      }
      const client = await openCore(diagram);
      await changeDialect(client, "sqlite");
      const asSqlite = endColumns(await documentOf(client)).map((column) => column.type);
      expect(asSqlite).toEqual([named(typeName), named("integer")]);
      await changeDialect(client, "mysql");
      const [foreignKey, key] = endColumns(await documentOf(client));
      expect([foreignKey!.type, key!.type]).toEqual([named("bigint"), named("bigint")]);
      expect([foreignKey!.unsigned, key!.unsigned]).toEqual([false, false]);
      expect(key!.auto_increment).toBe(true);
      client.close();
    },
  );

  test("DB-10.8 the default functions are written each dialect's way, both ways", async () => {
    const cases: { from: Dialect; written: string; inSqlite: string; back: string }[] = [
      { from: "postgresql", written: "now()", inSqlite: "CURRENT_TIMESTAMP", back: "now()" },
      {
        from: "postgresql",
        written: "gen_random_uuid()",
        inSqlite: "lower(hex(randomblob(16)))",
        back: "gen_random_uuid()",
      },
      {
        from: "mysql",
        written: "CURRENT_TIMESTAMP(6)",
        inSqlite: "CURRENT_TIMESTAMP",
        back: "CURRENT_TIMESTAMP",
      },
      { from: "mysql", written: "curdate()", inSqlite: "CURRENT_DATE", back: "CURRENT_DATE" },
      { from: "mariadb", written: "curtime()", inSqlite: "CURRENT_TIME", back: "CURRENT_TIME" },
      {
        from: "mariadb",
        written: "uuid()",
        inSqlite: "lower(hex(randomblob(16)))",
        back: "uuid()",
      },
    ];
    for (const { from, written, inSqlite, back } of cases) {
      const diagram = diagramWithTypes(from, [named("text")]);
      usersColumns(diagram)[0]!.default = expression(written);
      const client = await openCore(diagram);
      const currentDefault = async () => usersColumns(await documentOf(client))[0]!.default;
      await changeDialect(client, "sqlite");
      expect(await currentDefault(), written).toEqual(expression(inSqlite));
      await changeDialect(client, from);
      expect(await currentDefault(), written).toEqual(expression(back));
      client.close();
    }
  });

  test("DB-10.8 SQLite's datetime('now') becomes the other dialect's current time", async () => {
    for (const [dialect, expected] of [
      ["mysql", "CURRENT_TIMESTAMP"],
      ["mariadb", "CURRENT_TIMESTAMP"],
      ["postgresql", "now()"],
    ] as const) {
      const diagram = diagramWithTypes("sqlite", [named("datetime")]);
      usersColumns(diagram)[0]!.default = expression("datetime('now')");
      const client = await openCore(diagram);
      await changeDialect(client, dialect);
      expect(usersColumns(await documentOf(client))[0]!.default).toEqual(expression(expected));
      client.close();
    }
  });
});
