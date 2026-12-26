// The type catalog per dialect (DB-06.1), read with `catalog.get` through messages, and its
// coverage of every type PostgreSQL, MySQL (DB-06.2) and MariaDB (DB-11.1) document as built in,
// SQLite's list and affinity rules (DB-10.2, DB-10.3) and every column type of SQL Server
// (DB-15.2).
import { readFileSync } from "node:fs";

import type { CatalogType, Dialect, TypeAttribute, TypeFamily } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  decodeDocument,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { findCatalogType } from "./index";
import { sqliteAffinity } from "./sqlite-affinity";

// PostgreSQL 19, Chapter 8 Data Types: every name and alias of Table 8.1
// (https://www.postgresql.org/docs/current/datatype.html), `jsonpath` (8.14.7) and the built-in
// range and multirange types (8.17.1, https://www.postgresql.org/docs/current/rangetypes.html),
// read 2026-12-10.
const postgresqlDocumentedTypes = [
  "bigint",
  "int8",
  "bigserial",
  "serial8",
  "bit",
  "bit varying",
  "varbit",
  "boolean",
  "bool",
  "box",
  "bytea",
  "character",
  "char",
  "character varying",
  "varchar",
  "cidr",
  "circle",
  "date",
  "double precision",
  "float",
  "float8",
  "inet",
  "integer",
  "int",
  "int4",
  "interval",
  "json",
  "jsonb",
  "line",
  "lseg",
  "macaddr",
  "macaddr8",
  "money",
  "numeric",
  "decimal",
  "path",
  "pg_lsn",
  "pg_snapshot",
  "point",
  "polygon",
  "real",
  "float4",
  "smallint",
  "int2",
  "smallserial",
  "serial2",
  "serial",
  "serial4",
  "text",
  "time",
  "time without time zone",
  "time with time zone",
  "timetz",
  "timestamp",
  "timestamp without time zone",
  "timestamp with time zone",
  "timestamptz",
  "tsquery",
  "tsvector",
  "txid_snapshot",
  "uuid",
  "xml",
  "jsonpath",
  "int4range",
  "int8range",
  "numrange",
  "tsrange",
  "tstzrange",
  "daterange",
  "int4multirange",
  "int8multirange",
  "nummultirange",
  "tsmultirange",
  "tstzmultirange",
  "datemultirange",
];

// MySQL 9.7, Chapter 13 Data Types (https://dev.mysql.com/doc/refman/9.5/en/data-types.html,
// redirects to 9.7): the numeric, date and time, string, spatial (13.4.1), JSON and vector
// (13.3.5) types with their synonyms, and the other vendors' names MySQL maps (13.9,
// https://dev.mysql.com/doc/refman/9.5/en/other-vendor-data-types.html), read 2026-12-10. Left
// out on purpose: `serial` (also sets unsigned, auto increment and unique) and `long` (it would
// put `mediumtext` before `longtext` when `long` is typed in the picker).
const mysqlDocumentedTypes = [
  "tinyint",
  "smallint",
  "mediumint",
  "int",
  "integer",
  "bigint",
  "decimal",
  "dec",
  "numeric",
  "fixed",
  "float",
  "double",
  "double precision",
  "real",
  "bit",
  "bool",
  "boolean",
  "date",
  "datetime",
  "timestamp",
  "time",
  "year",
  "char",
  "character",
  "nchar",
  "national char",
  "varchar",
  "character varying",
  "nvarchar",
  "national varchar",
  "nchar varchar",
  "binary",
  "varbinary",
  "tinyblob",
  "blob",
  "mediumblob",
  "longblob",
  "tinytext",
  "text",
  "mediumtext",
  "longtext",
  "enum",
  "set",
  "geometry",
  "point",
  "linestring",
  "polygon",
  "multipoint",
  "multilinestring",
  "multipolygon",
  "geometrycollection",
  "geomcollection",
  "json",
  "vector",
  "int1",
  "int2",
  "int3",
  "int4",
  "int8",
  "middleint",
  "float4",
  "float8",
  "long varchar",
  "long varbinary",
];

// MariaDB's numeric, string and date and time data type pages
// (https://mariadb.com/docs/server/reference/data-types), its geometry types
// (https://mariadb.com/docs/server/reference/sql-structure/geometry/geometry-types) and `vector`
// (https://mariadb.com/docs/server/reference/sql-structure/vectors/vector), read 2026-12-22. Left
// out on purpose: `serial` and `long` (as in MySQL's list above), `row` (a variable type of stored
// routines, not a column type) and `number`, `varchar2`, `clob` and `raw`, which their pages show
// in Oracle mode only.
const mariadbDocumentedTypes = [
  "tinyint",
  "smallint",
  "mediumint",
  "int",
  "integer",
  "bigint",
  "decimal",
  "dec",
  "numeric",
  "fixed",
  "float",
  "double",
  "real",
  "bit",
  "bool",
  "boolean",
  "int1",
  "int2",
  "int3",
  "int4",
  "int8",
  "middleint",
  "float4",
  "float8",
  "date",
  "datetime",
  "timestamp",
  "time",
  "year",
  "char",
  "character",
  "nchar",
  "varchar",
  "binary",
  "varbinary",
  "tinyblob",
  "blob",
  "mediumblob",
  "longblob",
  "tinytext",
  "text",
  "mediumtext",
  "longtext",
  "enum",
  "set",
  "json",
  "geometry",
  "point",
  "linestring",
  "polygon",
  "multipoint",
  "multilinestring",
  "multipolygon",
  "geometrycollection",
  "vector",
  "double precision",
  "national char",
  "national varchar",
  "nchar varchar",
  "long varchar",
  "long varbinary",
  "char varying",
  "varcharacter",
  "national char varying",
  "national character",
  "national character varying",
  "national varcharacter",
  "nchar varcharacter",
  "nchar varying",
  "char byte",
  "long char varying",
  "long character varying",
  "long varcharacter",
  "sql_tsi_year",
  "uuid",
  "inet4",
  "inet6",
  "xmltype",
];

// SQL Server: Microsoft's Data types (Transact-SQL)
// (https://learn.microsoft.com/en-us/sql/t-sql/data-types/data-types-transact-sql) and the names of
// Data type synonyms (https://learn.microsoft.com/en-us/sql/t-sql/data-types/data-type-synonyms-transact-sql),
// read 2026-12-23. Left out on purpose: `cursor` and `table`, types of variables and not of columns.
const sqlserverDocumentedTypes = [
  "tinyint",
  "smallint",
  "int",
  "bigint",
  "bit",
  "decimal",
  "numeric",
  "money",
  "smallmoney",
  "float",
  "real",
  "date",
  "time",
  "datetime2",
  "datetimeoffset",
  "datetime",
  "smalldatetime",
  "char",
  "varchar",
  "text",
  "nchar",
  "nvarchar",
  "ntext",
  "binary",
  "varbinary",
  "image",
  "geography",
  "geometry",
  "hierarchyid",
  "json",
  "vector",
  "rowversion",
  "sql_variant",
  "uniqueidentifier",
  "xml",
  "binary varying",
  "char varying",
  "character",
  "character varying",
  "dec",
  "double precision",
  "integer",
  "national character",
  "national char",
  "national character varying",
  "national char varying",
  "national text",
  "timestamp",
];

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

const dialectsWithCatalogs: Dialect[] = ["mysql", "mariadb", "postgresql", "sqlserver"];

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
      aliases: ["character varying", "nvarchar", "national varchar", "nchar varchar"],
      params: [{ name: "length", required: true, default: 255 }],
      family: "string",
      supports: [],
    });
    expect(mysqlTypes.find((catalogType) => catalogType.name === "bigint")).toMatchObject({
      family: "integer",
      supports: ["unsigned", "auto_increment"],
    });
  });

  test("DB-06.2 the PostgreSQL catalog has every type PostgreSQL documents as built in", () => {
    const missing = postgresqlDocumentedTypes.filter(
      (typeName) => findCatalogType("postgresql", typeName) === undefined,
    );
    expect(missing).toEqual([]);
  });

  test("DB-06.2 the MySQL catalog has every type MySQL documents as built in", () => {
    const missing = mysqlDocumentedTypes.filter(
      (typeName) => findCatalogType("mysql", typeName) === undefined,
    );
    expect(missing).toEqual([]);
  });

  test("DB-11.1 the MariaDB catalog covers every type MariaDB documents as built in", () => {
    const missing = mariadbDocumentedTypes.filter(
      (typeName) => findCatalogType("mariadb", typeName) === undefined,
    );
    expect(missing).toEqual([]);
  });

  test("DB-11.1 the MariaDB picker lists uuid, inet4 and inet6", async () => {
    const mariadbTypes = await catalogTypes("mariadb");
    const listedNames = mariadbTypes
      .filter((catalogType) => catalogType.is_listed !== false)
      .map((catalogType) => catalogType.name);
    expect(listedNames).toEqual(expect.arrayContaining(["uuid", "inet4", "inet6"]));
    // MySQL has none of them, so they are MariaDB's own.
    for (const typeName of ["uuid", "inet4", "inet6", "xmltype"]) {
      expect(findCatalogType("mysql", typeName), typeName).toBeUndefined();
    }
  });

  test("DB-15.2 the SQL Server catalog has every type Microsoft documents for columns", async () => {
    const missing = sqlserverDocumentedTypes.filter(
      (typeName) => findCatalogType("sqlserver", typeName) === undefined,
    );
    expect(missing).toEqual([]);
    for (const typeName of ["cursor", "table"]) {
      expect(findCatalogType("sqlserver", typeName), typeName).toBeUndefined();
    }
    const sqlserverTypes = await catalogTypes("sqlserver");
    const namesWhere = (isWanted: (catalogType: CatalogType) => boolean) =>
      sqlserverTypes.filter(isWanted).map((catalogType) => catalogType.name);
    expect(namesWhere((catalogType) => catalogType.is_listed === false)).toEqual([
      "text",
      "ntext",
      "image",
      "rowversion",
      "sql_variant",
      "hierarchyid",
      "geometry",
      "geography",
      "json",
      "vector",
    ]);
    // The types an identity column may have, and no other setting on any type.
    expect(namesWhere((catalogType) => catalogType.supports.length > 0)).toEqual([
      "tinyint",
      "smallint",
      "int",
      "bigint",
      "decimal",
    ]);
    expect(new Set(sqlserverTypes.flatMap((catalogType) => catalogType.supports))).toEqual(
      new Set(["auto_increment", "identity"]),
    );
  });

  test("DB-15.2 the catalog says which SQL Server lengths may be the word max", async () => {
    const lengthsWithMax = (await catalogTypes("sqlserver")).filter((catalogType) =>
      catalogType.params.some((param) => param.words?.includes("max")),
    );
    expect(lengthsWithMax.map((catalogType) => catalogType.name)).toEqual([
      "nvarchar",
      "varchar",
      "varbinary",
    ]);
    for (const { params } of lengthsWithMax) {
      expect(params).toEqual([{ name: "length", required: false, default: 255, words: ["max"] }]);
    }
  });

  test("DB-15.2 nvarchar(max) keeps max through an update, a save and an open", async () => {
    const client = new CoreClient(inProcessTransport(createTypescriptCore()));
    const diagram = blogDiagram();
    diagram.dialect = "sqlserver";
    await client.request("open", { bytes: encodeDocument(diagram) });
    const type = { name: "nvarchar", params: ["max"], array_dims: 0 };
    await client.request("apply", {
      label: "Test",
      merge_key: null,
      ops: [{ op: "column.update", id: "c-users-email", set: { type } }],
    });
    const saved = await client.request("serialize", { format: "dbtablesketch" });
    await client.request("open", { bytes: saved.bytes });
    const reopened = await client.request("serialize", { format: "dbtablesketch" });
    const email = decodeDocument(reopened.bytes)
      .schema.tables.flatMap((table) => table.columns)
      .find((column) => column.id === "c-users-email");
    expect(email?.type).toEqual(type);
    client.close();
  });

  test("DB-10.2 the SQLite catalog lists one type per storage class and the common names, each with its affinity", async () => {
    const sqliteTypes = await catalogTypes("sqlite");
    expect(sqliteTypes.map((catalogType) => catalogType.name)).toEqual([
      "integer",
      "real",
      "text",
      "blob",
      "numeric",
      "int",
      "bigint",
      "varchar",
      "boolean",
      "date",
      "datetime",
      "decimal",
      "double",
      "float",
    ]);
    for (const catalogType of sqliteTypes) {
      expect(catalogTypeProblems(catalogType), catalogType.name).toEqual([]);
      expect(catalogType.is_listed, catalogType.name).toBeUndefined();
      for (const typeName of [catalogType.name, ...catalogType.aliases]) {
        expect(catalogType.description, typeName).toMatch(
          new RegExp(`, ${sqliteAffinity(typeName)} affinity$`),
        );
      }
    }
    const paramDefaults = (typeName: string) =>
      findCatalogType("sqlite", typeName)?.params.map((param) => param.default);
    expect(paramDefaults("varchar")).toEqual([255]);
    expect(paramDefaults("decimal")).toEqual([10, 2]);
  });

  test("DB-10.3 any type name gets the affinity SQLite's rules give it", () => {
    const affinityFile = new URL(
      "../../../../../../../packages/core-protocol/fixtures/catalog/sqlite-affinity.json",
      import.meta.url,
    );
    const documentedAffinities: Record<string, string> = JSON.parse(
      readFileSync(affinityFile, "utf8"),
    );
    const typeNames = Object.keys(documentedAffinities);
    expect(typeNames.length).toBeGreaterThan(25);
    expect(
      Object.fromEntries(typeNames.map((typeName) => [typeName, sqliteAffinity(typeName)])),
    ).toEqual(documentedAffinities);
  });
});
