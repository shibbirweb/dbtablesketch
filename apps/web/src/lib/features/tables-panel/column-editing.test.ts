// The pure parts of column editing: reading typed types against the catalog (CO-03, CO-11,
// CO-18.1), default values and their kinds (CO-05) and the key type rule (CO-02.3). The catalog
// comes from the core in its worker, through `catalog.get`.
import type { Column, Table, TypeCatalog } from "@dbtablesketch/core-protocol";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { startCoreWorker, type CoreClient } from "#lib/core";
import { mysqlTypes as previewMysqlTypes } from "#lib/features/design-preview/mysql-types.ts";
import { postgresqlTypes as previewPostgresqlTypes } from "#lib/features/design-preview/postgresql-types.ts";

import { columnKeyType, keyTypeOperations } from "./column-keys.ts";
import {
  matchingTypes,
  parseTypeText,
  typeGroupOf,
  typeSupports,
  typeText,
  typeTextForPick,
} from "./column-type-text.ts";
import { defaultText, inferDefault } from "./default-values.ts";

let client: CoreClient;
let postgresql: TypeCatalog;
let mysql: TypeCatalog;
let sqlserver: TypeCatalog;

beforeAll(async () => {
  client = startCoreWorker();
  postgresql = await client.request("catalog.get", { dialect: "postgresql" });
  mysql = await client.request("catalog.get", { dialect: "mysql" });
  sqlserver = await client.request("catalog.get", { dialect: "sqlserver" });
});

afterAll(() => client.close());

function column(id: string, extra: Partial<Column> = {}): Column {
  return {
    id,
    name: id,
    type: { name: "bigint", params: [], array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...extra,
  };
}

function table(columns: Column[], indexes: Table["indexes"] = []): Table {
  return {
    id: "t",
    schema_id: null,
    name: "t",
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns,
    indexes,
    checks: [],
    records: null,
  };
}

describe("SQL Server defaults", () => {
  test("DB-15.3 each default function of SQL Server is kept as a function", () => {
    for (const functionCall of [
      "getdate()",
      "getutcdate()",
      "sysdatetime()",
      "sysutcdatetime()",
      "sysdatetimeoffset()",
      "CURRENT_TIMESTAMP",
      "newid()",
      "newsequentialid()",
      "SUSER_SNAME()",
    ]) {
      const expression = { kind: "expression", value: functionCall } as const;
      expect(inferDefault(functionCall, "date_time", sqlserver)).toEqual(expression);
      expect(defaultText(expression, "date_time", sqlserver)).toBe(functionCall);
    }
    expect(inferDefault("now()", "date_time", sqlserver)).toEqual({
      kind: "string",
      value: "now()",
    });
  });
});

describe("type text", () => {
  test("CO-03.1 matching finds a type by an alias and ranks exact names first", () => {
    const [first] = matchingTypes(postgresql, "int8");
    expect(first?.catalogType.name).toBe("bigint");
    expect(first?.matchedAlias).toBe("int8");
    expect(matchingTypes(mysql, "jsonb")).toEqual([]);
    expect(matchingTypes(mysql, "").length).toBe(
      mysql.types.filter((catalogType) => catalogType.is_listed !== false).length,
    );
  });

  test("DB-06.2 the unfiltered picker lists the design preview's types, search only types show when typed", () => {
    const listedNames = (catalog: TypeCatalog) =>
      matchingTypes(catalog, "").map(({ catalogType }) => catalogType.name);
    expect(new Set(listedNames(postgresql))).toEqual(
      new Set(previewPostgresqlTypes.map((type) => type.name)),
    );
    expect(new Set(listedNames(mysql))).toEqual(
      new Set(previewMysqlTypes.map((type) => type.name)),
    );
    const firstFound = (catalog: TypeCatalog, typedText: string) =>
      matchingTypes(catalog, typedText)[0]?.catalogType.name;
    expect(firstFound(postgresql, "geometry")).toBe("geometry");
    expect(firstFound(postgresql, "geog")).toBe("geography");
    expect(firstFound(postgresql, "bit varying")).toBe("varbit");
    expect(firstFound(postgresql, "int8")).toBe("bigint");
    expect(firstFound(mysql, "longblob")).toBe("longblob");
    expect(firstFound(mysql, "geomcollection")).toBe("geometrycollection");
  });

  test("CO-03.2 params typed with the type become numbers in params", () => {
    expect(parseTypeText("decimal(8,2)", postgresql)).toEqual({
      name: "decimal",
      params: [8, 2],
      array_dims: 0,
    });
    expect(parseTypeText("numeric( 12 , 4 )", postgresql)).toEqual({
      name: "decimal",
      params: [12, 4],
      array_dims: 0,
    });
  });

  test("DB-15.2 max is kept as a length in lower case, whatever case it is typed in", () => {
    for (const typedText of ["nvarchar(max)", "NVARCHAR(MAX)", "nvarchar( Max )"]) {
      expect(parseTypeText(typedText, sqlserver)).toEqual({
        name: "nvarchar",
        params: ["max"],
        array_dims: 0,
      });
    }
    expect(parseTypeText("varchar(MAX)", postgresql)).toMatchObject({ params: ["MAX"] });
  });

  test("CO-03.3 an unknown name is kept as typed, as a custom type", () => {
    expect(parseTypeText("citext", postgresql)).toEqual({
      name: "citext",
      params: [],
      array_dims: 0,
    });
    expect(parseTypeText("  ", postgresql)).toBeNull();
  });

  test("CO-03.3 a type name in quotes is kept whole, whatever it holds", () => {
    const cases = [
      { typedText: '"Name"', name: '"Name"', params: [], arrayDims: 0 },
      { typedText: 'sales."Name"[]', name: 'sales."Name"', params: [], arrayDims: 1 },
      { typedText: '"size (old)  [1]"', name: '"size (old)  [1]"', params: [], arrayDims: 0 },
      { typedText: '"a ""b"" (c)" (3) []', name: '"a ""b"" (c)"', params: [3], arrayDims: 1 },
    ];
    for (const { typedText, name, params, arrayDims } of cases) {
      const type = parseTypeText(typedText, postgresql);
      expect(type, typedText).toEqual({ name, params, array_dims: arrayDims });
      expect(parseTypeText(typeText(type!), postgresql), typedText).toEqual(type);
    }
  });

  test("CO-09.1 enum and set params are their values", () => {
    expect(parseTypeText("enum('a', 'b,c')", mysql)).toEqual({
      name: "enum",
      params: [],
      array_dims: 0,
      values: ["a", "b,c"],
    });
    expect(typeText({ name: "set", params: [], array_dims: 0, values: ["x"] })).toBe("set");
  });

  test("CO-09.5 the picker lists the diagram's named enums in an Enums group, found by name in any case", () => {
    const namedEnums = [
      { name: "fulfillment_status", description: "pending, packed" },
      { name: "Coupon_Kind", description: "no values yet" },
    ];
    const everything = matchingTypes(postgresql, "", namedEnums);
    const listedTypes = postgresql.types.filter((catalogType) => catalogType.is_listed !== false);
    expect(everything).toHaveLength(listedTypes.length + 2);
    const enumOptions = everything.filter((option) => typeGroupOf(option) === "enums");
    expect(enumOptions.map((option) => option.catalogType.name)).toEqual([
      "fulfillment_status",
      "Coupon_Kind",
    ]);
    expect(enumOptions[0]?.catalogType.description).toBe("pending, packed");
    expect(typeGroupOf(everything.find((option) => option.catalogType.name === "enum")!)).toBe(
      "other",
    );
    const [found] = matchingTypes(postgresql, "coupon", namedEnums);
    expect(found).toMatchObject({ isNamedEnum: true, catalogType: { name: "Coupon_Kind" } });
    expect(typeTextForPick(found!.catalogType, "coupon")).toBe("Coupon_Kind");
    expect(typeText({ enum_id: "e1", array_dims: 0 }, new Map([["e1", "coupon_kind"]]))).toBe(
      "coupon_kind",
    );
  });

  test("CO-11.1 brackets are array dimensions", () => {
    expect(parseTypeText("int[][]", postgresql)).toEqual({
      name: "integer",
      params: [],
      array_dims: 2,
    });
    expect(typeText({ name: "text", params: [], array_dims: 1 })).toBe("text[]");
  });

  test("CO-18.1 varchar and char without a length take 255 and 1; a given length is kept", () => {
    expect(parseTypeText("varchar", mysql)).toEqual({
      name: "varchar",
      params: [255],
      array_dims: 0,
    });
    expect(parseTypeText("character", postgresql)).toEqual({
      name: "char",
      params: [1],
      array_dims: 0,
    });
    expect(parseTypeText("char(36)", mysql)).toEqual({
      name: "char",
      params: [36],
      array_dims: 0,
    });
    const varchar = postgresql.types.find((type) => type.name === "varchar")!;
    expect(typeTextForPick(varchar, "")).toBe("varchar(255)");
    expect(typeTextForPick(varchar, "varchar(80)[]")).toBe("varchar(80)[]");
  });
});

describe("type attributes", () => {
  test("CO-08.1 MySQL offers unsigned for integer, decimal and float types and auto increment for integer types only; PostgreSQL never offers unsigned", () => {
    const offers = (catalog: TypeCatalog, typeText: string) => {
      const type = parseTypeText(typeText, catalog)!;
      return {
        autoIncrement: typeSupports(catalog, type, "auto_increment"),
        unsigned: typeSupports(catalog, type, "unsigned"),
      };
    };
    expect(offers(mysql, "int")).toEqual({ autoIncrement: true, unsigned: true });
    expect(offers(mysql, "tinyint(1)")).toEqual({ autoIncrement: true, unsigned: true });
    for (const typeText of ["decimal(10,2)", "numeric", "float", "double", "real"]) {
      expect(offers(mysql, typeText), typeText).toEqual({ autoIncrement: false, unsigned: true });
    }
    for (const typeText of ["text", "varchar(80)", "datetime", "boolean"]) {
      expect(offers(mysql, typeText), typeText).toEqual({ autoIncrement: false, unsigned: false });
    }
    expect(offers(postgresql, "integer")).toEqual({ autoIncrement: true, unsigned: false });
    for (const typeText of ["decimal", "real", "double precision", "serial", "text"]) {
      expect(offers(postgresql, typeText), typeText).toEqual({
        autoIncrement: false,
        unsigned: false,
      });
    }
  });
});

describe("default values", () => {
  test("CO-05.1 a function the dialect knows is an expression, with or without parentheses", () => {
    expect(inferDefault("now()", "date_time", postgresql)).toEqual({
      kind: "expression",
      value: "now()",
    });
    expect(inferDefault("CURRENT_TIMESTAMP", "date_time", mysql)?.kind).toBe("expression");
    expect(inferDefault("uuid_generate_v4()", "uuid", postgresql)?.kind).toBe("expression");
    expect(inferDefault("uuid_generate_v4()", "string", mysql)?.kind).toBe("string");
  });

  test("CO-05.2 a number on a numeric column is a number; text or a number elsewhere is a string", () => {
    expect(inferDefault("-1.5", "decimal", postgresql)).toEqual({ kind: "number", value: -1.5 });
    expect(inferDefault("42", "string", postgresql)).toEqual({ kind: "string", value: "42" });
    expect(inferDefault("pending", "string", postgresql)).toEqual({
      kind: "string",
      value: "pending",
    });
    expect(inferDefault("TRUE", "boolean", postgresql)).toEqual({ kind: "boolean", value: true });
    expect(inferDefault("null", "integer", postgresql)).toEqual({ kind: "null" });
    expect(inferDefault("", "integer", postgresql)).toBeNull();
  });

  test("DB-15.3 1 and 0 are numbers on SQL Server's bit, and text on PostgreSQL's types as before", () => {
    for (const value of [1, 0]) {
      const number = { kind: "number", value } as const;
      expect(inferDefault(String(value), "boolean", sqlserver)).toEqual(number);
      expect(defaultText(number, "boolean", sqlserver)).toBe(String(value));
      expect(inferDefault(String(value), "boolean", postgresql)).toEqual({
        kind: "string",
        value: String(value),
      });
    }
    const bitOfPostgresql = postgresql.types.find((type) => type.name === "bit");
    expect(inferDefault("1", bitOfPostgresql?.family, postgresql)?.kind).toBe("string");
    expect(inferDefault("2", "boolean", sqlserver)).toEqual({ kind: "string", value: "2" });
    expect(inferDefault("true", "boolean", sqlserver)).toEqual({ kind: "boolean", value: true });
  });

  test("CO-05.3 single quotes force a string, and such a string is shown in quotes again", () => {
    const quoted = inferDefault("'now()'", "date_time", postgresql);
    expect(quoted).toEqual({ kind: "string", value: "now()" });
    expect(defaultText(quoted, "date_time", postgresql)).toBe("'now()'");
    expect(defaultText({ kind: "string", value: "pending" }, "string", postgresql)).toBe("pending");
    expect(defaultText({ kind: "string", value: "it's" }, "string", postgresql)).toBe("it's");
    expect(defaultText({ kind: "string", value: "7" }, "integer", postgresql)).toBe("'7'");
  });
});

describe("key types", () => {
  test("CO-02.3 Primary key and Unique are flags, Index is a one-column index, None clears both", () => {
    const id = column("id", { primary_key: true });
    const email = column("email", { nullable: true });
    const users = table([id, email]);
    expect(columnKeyType(users, id)).toBe("primary");
    expect(columnKeyType(users, email)).toBe("none");

    expect(keyTypeOperations(users, email, "index", () => "i-new")).toEqual([
      {
        op: "index.add",
        table_id: "t",
        index: {
          id: "i-new",
          name: null,
          kind: "index",
          method: null,
          parts: [{ column_id: "email", order: "asc" }],
          comment: "",
        },
      },
    ]);
    const indexed = table(
      [id, email],
      [
        {
          id: "i-email",
          name: null,
          kind: "index",
          method: null,
          parts: [{ column_id: "email", order: "asc" }],
          comment: "",
        },
      ],
    );
    expect(columnKeyType(indexed, email)).toBe("index");
    expect(keyTypeOperations(indexed, email, "unique", () => "unused")).toEqual([
      { op: "column.update", id: "email", set: { unique: true } },
      { op: "index.delete", id: "i-email" },
    ]);
    // The primary key moves to the chosen column, which stops being nullable.
    expect(keyTypeOperations(users, email, "primary", () => "unused")).toEqual([
      { op: "column.update", id: "id", set: { primary_key: false } },
      { op: "column.update", id: "email", set: { primary_key: true, nullable: false } },
    ]);
    expect(keyTypeOperations(users, id, "primary", () => "unused")).toEqual([]);
  });
});
