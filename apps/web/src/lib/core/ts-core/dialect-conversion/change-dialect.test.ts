// The core's `dialect.change` (DB-14.1, DB-14.2) through messages: nearest types for every
// mapping group both ways, defaults, enums both ways, unknown types, the report and undo. The
// conformance check is in packages/core-protocol/conformance/checks/dialect-checks.ts.
import type { Column, ColumnType, Diagram, Dialect } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  decodeDocument,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient, CoreRequestError } from "../../core-client";
import { createTypescriptCore } from "../index";
import { dialectConversions } from "./dialect-conversions";

const fixedClock = () => new Date("2026-12-04T12:00:00.000Z");

const named = (name: string, params: (number | string)[] = [], arrayDims = 0): ColumnType => ({
  name,
  params,
  array_dims: arrayDims,
});

/** A diagram with one `things` table whose columns have the given types. */
function diagramWithTypes(dialect: Dialect, types: ColumnType[]): Diagram {
  const diagram = blogDiagram();
  diagram.dialect = dialect;
  const template = diagram.schema.tables[0]!.columns[1]!;
  diagram.schema.tables[0]!.columns = types.map((type, position) => ({
    ...structuredClone(template),
    id: `c-${position}`,
    name: `column_${position}`,
    type,
    unique: false,
  }));
  diagram.schema.relationships = [];
  diagram.schema.tables[1]!.columns[1]!.type = named("bigint");
  return diagram;
}

async function openCore(diagram: Diagram): Promise<CoreClient> {
  const client = new CoreClient(
    inProcessTransport(createTypescriptCore({ appVersion: "9.9.9", now: fixedClock })),
  );
  await client.request("open", { bytes: encodeDocument(diagram) });
  return client;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  return decodeDocument((await client.request("serialize", { format: "dbtablesketch" })).bytes);
}

async function changeDialect(client: CoreClient, dialect: Dialect) {
  return client.request("apply", {
    label: "Change dialect",
    merge_key: null,
    ops: [{ op: "dialect.change", dialect }],
  });
}

const usersColumns = (document: Diagram): Column[] => document.schema.tables[0]!.columns;

/** Converts one list of types and gives back the new types in the same order. */
async function convertTypes(from: Dialect, to: Dialect, types: ColumnType[]) {
  const client = await openCore(diagramWithTypes(from, types));
  const applied = await changeDialect(client, to);
  const document = await documentOf(client);
  client.close();
  return { types: usersColumns(document).map((column) => column.type), applied, document };
}

describe("dialect.change", () => {
  test("DB-14.1 PostgreSQL to MySQL maps every type of the registry to its nearest MySQL type", async () => {
    const { types, document } = await convertTypes("postgresql", "mysql", [
      named("integer"),
      named("int4"),
      named("serial"),
      named("smallserial"),
      named("bigserial"),
      named("uuid"),
      named("timestamptz"),
      named("timestamp", [6]),
      named("timetz"),
      named("boolean"),
      named("jsonb"),
      named("real"),
      named("double precision"),
      named("bytea"),
      named("money"),
      named("inet"),
      named("cidr"),
      named("macaddr"),
      named("interval"),
      named("xml"),
      named("tsvector"),
    ]);
    expect(document.dialect).toBe("mysql");
    expect(types).toEqual([
      named("int"),
      named("int"),
      named("int"),
      named("smallint"),
      named("bigint"),
      named("char", [36]),
      named("datetime"),
      named("datetime", [6]),
      named("time"),
      named("boolean"),
      named("json"),
      named("float"),
      named("double"),
      named("blob"),
      named("decimal", [19, 2]),
      named("varchar", [45]),
      named("varchar", [45]),
      named("varchar", [17]),
      named("varchar", [64]),
      named("text"),
      named("text"),
    ]);
  });

  test("DB-14.1 MySQL to PostgreSQL maps every type of the registry to its nearest PostgreSQL type", async () => {
    const { types } = await convertTypes("mysql", "postgresql", [
      named("int", [11]),
      named("mediumint"),
      named("tinyint"),
      named("tinyint", [1]),
      named("char", [36]),
      named("char", [2]),
      named("datetime"),
      named("json"),
      named("float"),
      named("double"),
      named("blob"),
      named("binary", [16]),
      named("varbinary", [255]),
      named("tinytext"),
      named("mediumtext"),
      named("longtext"),
      named("year"),
      named("bit", [1]),
    ]);
    expect(types).toEqual([
      named("integer"),
      named("integer"),
      named("smallint"),
      named("boolean"),
      named("uuid"),
      named("char", [2]),
      named("timestamptz"),
      named("jsonb"),
      named("real"),
      named("double precision"),
      named("bytea"),
      named("bytea"),
      named("bytea"),
      named("text"),
      named("text"),
      named("text"),
      named("smallint"),
      named("boolean"),
    ]);
  });

  test("DB-14.1 types both dialects know keep their name and parameters, unknown types are kept", async () => {
    const shared = [
      named("varchar", [120]),
      named("decimal", [10, 2]),
      named("text"),
      named("date"),
      named("bigint"),
      named("point"),
      named("geometry"),
      named("polygon"),
    ];
    const unknown = named("wallet_kind", ["x"]);
    for (const [from, to] of [
      ["postgresql", "mysql"],
      ["mysql", "postgresql"],
    ] as const) {
      const { types, applied } = await convertTypes(from, to, [...shared, unknown]);
      expect(types).toEqual([...shared, unknown]);
      // Only the unknown type is reported: the spatial types both catalogs know are exact.
      expect(applied.dialect_change?.columns_without_exact_match).toHaveLength(1);
    }
  });

  test("DB-14.1 known default functions are written the other dialect's way, other defaults kept", async () => {
    const diagram = diagramWithTypes("postgresql", [
      named("timestamptz"),
      named("timestamp"),
      named("text"),
    ]);
    const [createdAt, updatedAt, note] = usersColumns(diagram);
    createdAt!.default = { kind: "expression", value: "now()" };
    updatedAt!.default = { kind: "expression", value: "CURRENT_DATE" };
    note!.default = { kind: "string", value: "now()" };
    const client = await openCore(diagram);
    await changeDialect(client, "mysql");
    expect(usersColumns(await documentOf(client)).map((column) => column.default)).toEqual([
      { kind: "expression", value: "CURRENT_TIMESTAMP" },
      { kind: "expression", value: "CURRENT_DATE" },
      { kind: "string", value: "now()" },
    ]);
    await changeDialect(client, "postgresql");
    expect(usersColumns(await documentOf(client))[0]!.default).toEqual({
      kind: "expression",
      value: "now()",
    });
    client.close();
  });

  test("DB-14.1 MySQL to PostgreSQL turns each column's values into a named enum of its own", async () => {
    const diagram = diagramWithTypes("mysql", [
      { ...named("enum"), values: ["draft", "published"] },
      { ...named("set"), values: ["email", "sms"] },
      { ...named("enum"), values: [] },
    ]);
    diagram.schema.tables[0]!.name = "posts_meta";
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "postgresql");
    const document = await documentOf(client);
    expect(
      document.schema.enums.map((namedEnum) => ({
        name: namedEnum.name,
        values: namedEnum.values.map((value) => value.name),
      })),
    ).toEqual([
      { name: "posts_meta_column_0", values: ["draft", "published"] },
      { name: "posts_meta_column_1", values: ["email", "sms"] },
      { name: "posts_meta_column_2", values: [] },
    ]);
    expect(usersColumns(document).map((column) => column.type)).toEqual(
      document.schema.enums.map((namedEnum) => ({ enum_id: namedEnum.id, array_dims: 0 })),
    );
    // A set chooses many values, an enum one: only the set has no exact match.
    expect(applied.dialect_change?.columns_without_exact_match).toEqual([
      {
        table_id: "t-users",
        column_id: "c-1",
        table_name: "posts_meta",
        column_name: "column_1",
        old_type: "set",
        new_type: "posts_meta_column_1",
      },
    ]);
    client.close();
  });

  test("DB-14.1 a named enum is numbered while its name is taken, ignoring case", async () => {
    const diagram = diagramWithTypes("mysql", [{ ...named("enum"), values: ["a"] }]);
    diagram.schema.tables[0]!.name = "users";
    diagram.schema.tables[0]!.columns[0]!.name = "role";
    diagram.schema.enums = [
      { id: "e-taken", schema_id: null, name: "USERS_ROLE", values: [], comment: "" },
    ];
    const client = await openCore(diagram);
    await changeDialect(client, "postgresql");
    expect((await documentOf(client)).schema.enums.map((namedEnum) => namedEnum.name)).toEqual([
      "USERS_ROLE",
      "users_role_2",
    ]);
    client.close();
  });

  test("DB-14.1 PostgreSQL to MySQL copies a named enum's values into each column using it", async () => {
    const diagram = diagramWithTypes("postgresql", [
      { enum_id: "e-status", array_dims: 0 },
      { enum_id: "e-status", array_dims: 0 },
      { ...named("enum"), values: ["own"] },
    ]);
    diagram.schema.enums = [
      {
        id: "e-status",
        schema_id: null,
        name: "order_status",
        values: [
          { name: "paid", comment: "" },
          { name: "shipped", comment: "" },
        ],
        comment: "",
      },
    ];
    const client = await openCore(diagram);
    const applied = await changeDialect(client, "mysql");
    const document = await documentOf(client);
    const statusValues = { ...named("enum"), values: ["paid", "shipped"] };
    expect(usersColumns(document).map((column) => column.type)).toEqual([
      statusValues,
      statusValues,
      { ...named("enum"), values: ["own"] },
    ]);
    expect(document.schema.enums).toEqual([]);
    expect(applied.dialect_change?.columns_without_exact_match).toEqual([]);
    client.close();
  });

  test("DB-14.2 the report lists every column without an exact match with its old and new type", async () => {
    const { applied } = await convertTypes("postgresql", "mysql", [
      named("integer"),
      named("uuid"),
      named("money"),
      named("text", [], 1),
      named("wallet_kind"),
      named("jsonb"),
    ]);
    expect(applied.dialect_change).toEqual({
      from: "postgresql",
      to: "mysql",
      columns_without_exact_match: [
        ["c-1", "column_1", "uuid", "char(36)"],
        ["c-2", "column_2", "money", "decimal(19,2)"],
        ["c-3", "column_3", "text[]", "text[]"],
        ["c-4", "column_4", "wallet_kind", "wallet_kind"],
      ].map(([columnId, columnName, oldType, newType]) => ({
        table_id: "t-users",
        column_id: columnId,
        table_name: "users",
        column_name: columnName,
        old_type: oldType,
        new_type: newType,
      })),
    });
  });

  /** The report's old and new type of each column, in column order. */
  const reportedTypes = (applied: Awaited<ReturnType<typeof changeDialect>>) =>
    applied.dialect_change?.columns_without_exact_match.map((column) => [
      column.old_type,
      column.new_type,
    ]);

  test("DB-11.4 MariaDB to MySQL maps uuid, inet4 and inet6 and reports each", async () => {
    const { types, applied } = await convertTypes("mariadb", "mysql", [
      named("uuid"),
      named("inet4"),
      named("inet6"),
      named("xmltype"),
      named("bigint"),
    ]);
    expect(types).toEqual([
      named("char", [36]),
      named("varchar", [15]),
      named("varchar", [39]),
      named("longtext"),
      named("bigint"),
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["uuid", "char(36)"],
      ["inet4", "varchar(15)"],
      ["inet6", "varchar(39)"],
      ["xmltype", "longtext"],
    ]);
  });

  test("DB-11.4 MariaDB to PostgreSQL keeps uuid and maps inet4 and inet6 to inet", async () => {
    const { types, applied } = await convertTypes("mariadb", "postgresql", [
      named("uuid"),
      named("inet4"),
      named("inet6"),
      named("xmltype"),
      named("int", [11]),
      named("char", [36]),
    ]);
    expect(types).toEqual([
      named("uuid"),
      named("inet"),
      named("inet"),
      named("xml"),
      named("integer"),
      named("uuid"),
    ]);
    expect(reportedTypes(applied)).toEqual([
      ["xmltype", "xml"],
      ["char(36)", "uuid"],
    ]);
  });

  test("DB-11.4 PostgreSQL to MariaDB keeps uuid and turns inet into inet6, reported", async () => {
    const { types, applied } = await convertTypes("postgresql", "mariadb", [
      named("uuid"),
      named("inet"),
      named("cidr"),
      named("jsonb"),
    ]);
    expect(types).toEqual([named("uuid"), named("inet6"), named("varchar", [45]), named("json")]);
    expect(reportedTypes(applied)).toEqual([
      ["inet", "inet6"],
      ["cidr", "varchar(45)"],
    ]);
  });

  test("DB-11.4 the default functions of MariaDB and PostgreSQL are rewritten into each other", async () => {
    const diagram = diagramWithTypes("mariadb", [
      named("uuid"),
      named("datetime"),
      named("datetime"),
    ]);
    const writtenDefaults = ["uuid()", "current_timestamp()", "CURRENT_TIMESTAMP"];
    usersColumns(diagram).forEach((column, position) => {
      column.default = { kind: "expression", value: writtenDefaults[position]! };
    });
    const client = await openCore(diagram);
    const expressions = (...values: string[]) =>
      values.map((value) => ({ kind: "expression", value }));
    const defaultValues = async () =>
      usersColumns(await documentOf(client)).map((column) => column.default);
    await changeDialect(client, "postgresql");
    expect(await defaultValues()).toEqual(expressions("gen_random_uuid()", "now()", "now()"));
    await changeDialect(client, "mariadb");
    expect(await defaultValues()).toEqual(
      expressions("uuid()", "CURRENT_TIMESTAMP", "CURRENT_TIMESTAMP"),
    );
    client.close();
  });

  test("DB-02.4 MySQL to MariaDB and back keeps every type and attribute and reports nothing", async () => {
    const diagram = diagramWithTypes("mysql", [
      named("bigint"),
      named("int", [11]),
      { ...named("enum"), values: ["draft", "published"] },
      { ...named("set"), values: ["email", "sms"] },
      named("tinyint", [1]),
      named("decimal", [10, 2]),
      named("char", [36]),
      named("json"),
      named("datetime", [6]),
    ]);
    const [id, quantity] = usersColumns(diagram);
    id!.unsigned = true;
    id!.auto_increment = true;
    quantity!.unsigned = true;
    const client = await openCore(diagram);
    const before = await documentOf(client);
    const toMariadb = await changeDialect(client, "mariadb");
    const asMariadb = await documentOf(client);
    expect(asMariadb.dialect).toBe("mariadb");
    expect(asMariadb.schema).toEqual(before.schema);
    expect(reportedTypes(toMariadb)).toEqual([]);
    const toMysql = await changeDialect(client, "mysql");
    expect(await documentOf(client)).toMatchObject({ dialect: "mysql", schema: before.schema });
    expect(reportedTypes(toMysql)).toEqual([]);
    client.close();
  });

  test("DB-02.4 MySQL's other name for geometrycollection becomes the one MariaDB reads", async () => {
    const { types, applied } = await convertTypes("mysql", "mariadb", [named("geomcollection")]);
    expect(types).toEqual([named("geometrycollection")]);
    expect(reportedTypes(applied)).toEqual([]);
  });

  test("DB-14.1 the switch is one undo step that restores types, defaults, enums and the dialect", async () => {
    const diagram = diagramWithTypes("postgresql", [
      { enum_id: "e-status", array_dims: 0 },
      named("uuid"),
      named("timestamptz"),
    ]);
    diagram.schema.enums = [
      {
        id: "e-status",
        schema_id: null,
        name: "order_status",
        values: [{ name: "paid", comment: "" }],
        comment: "",
      },
    ];
    usersColumns(diagram)[2]!.default = { kind: "expression", value: "now()" };
    const client = await openCore(diagram);
    const before = await documentOf(client);
    await changeDialect(client, "mysql");
    const after = await documentOf(client);
    const history = await client.request("undo", {});
    expect(history.revision).toBe(2);
    const undone = await documentOf(client);
    expect({ ...undone, meta: null }).toEqual({ ...before, meta: null });
    await client.request("redo", {});
    expect({ ...(await documentOf(client)), meta: null }).toEqual({ ...after, meta: null });
    client.close();
  });

  test("DB-14.1 the diagram's default column type follows the dialect", async () => {
    const diagram = diagramWithTypes("postgresql", [named("text")]);
    diagram.settings.default_column_type = named("uuid");
    const client = await openCore(diagram);
    await changeDialect(client, "mysql");
    expect((await documentOf(client)).settings.default_column_type).toEqual(named("char", [36]));
    client.close();
  });

  test("DB-14.1 a dialect with no conversion is refused and an unknown dialect is invalid", async () => {
    const client = await openCore(diagramWithTypes("postgresql", [named("text")]));
    const unsupported = await changeDialect(client, "sqlite").catch((error: unknown) => error);
    expect((unsupported as CoreRequestError).code).toBe("unsupported");
    const invalid = await changeDialect(client, "oracle" as Dialect).catch(
      (error: unknown) => error,
    );
    expect((invalid as CoreRequestError).code).toBe("invalid_op");
    expect((await documentOf(client)).dialect).toBe("postgresql");
    const same = await changeDialect(client, "postgresql");
    expect(same.dialect_change?.columns_without_exact_match).toEqual([]);
    client.close();
  });

  test("DB-14.1 every registry entry maps to a type the dialect switched to knows", async () => {
    const { findCatalogType } = await import("../type-catalog");
    for (const conversion of dialectConversions) {
      for (const mapping of conversion.types) {
        expect(
          findCatalogType(conversion.to, mapping.to),
          `${conversion.to} ${mapping.to}`,
        ).toBeDefined();
      }
    }
  });
});

describe("the diagram's dialect drives types and parsing", () => {
  const signlessSql = "CREATE TABLE plain (id int PRIMARY KEY, name varchar(50) NOT NULL);";

  /** What follows the diagram's dialect: its catalog, a type's attributes and the SQL reader. */
  async function dialectDriven(client: CoreClient) {
    const { dialect } = await client.request("diagram.summary", {});
    const catalog = await client.request("catalog.get", { dialect });
    const typeNames = catalog.types.map((type) => type.name);
    const integerType = catalog.types.find((type) => type.family === "integer")!;
    const parsed = await client.request("import.parse", {
      bytes: new TextEncoder().encode(signlessSql).buffer as ArrayBuffer,
    });
    await client.request("import.discard", { import_id: parsed.import_id });
    return {
      dialect,
      hasMediumint: typeNames.includes("mediumint"),
      hasJsonb: typeNames.includes("jsonb"),
      integerSupports: integerType.supports,
      parsedAs: parsed.dialect,
    };
  }

  test("DB-04.1 switching the diagram's dialect changes its catalog, a type's attributes and how sign-less SQL is read", async () => {
    const client = new CoreClient(
      inProcessTransport(createTypescriptCore({ appVersion: "9.9.9", now: fixedClock })),
    );
    await client.request("new", { name: "Shop", dialect: "mysql" });
    expect(await dialectDriven(client)).toEqual({
      dialect: "mysql",
      hasMediumint: true,
      hasJsonb: false,
      integerSupports: ["unsigned", "auto_increment"],
      parsedAs: "mysql",
    });
    await changeDialect(client, "postgresql");
    expect(await dialectDriven(client)).toEqual({
      dialect: "postgresql",
      hasMediumint: false,
      hasJsonb: true,
      integerSupports: ["auto_increment", "array"],
      parsedAs: "postgresql",
    });
    client.close();
  });
});
