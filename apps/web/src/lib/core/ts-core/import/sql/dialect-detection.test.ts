// The SQL dialect detected from the SQL itself (DB-08.1) and the MySQL default when the SQL shows
// no signs (DB-05.2), through `detectSqlDialect` and through the core's messages.
import type { Dialect } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../../core-client";
import { createTypescriptCore } from "../../index";
import { detectSqlDialect } from "./sql-importer";

function startCore(): CoreClient {
  return new CoreClient(inProcessTransport(createTypescriptCore()));
}

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** One statement per sign, and the same statement without it, which shows no sign at all. */
const signs: {
  sign: string;
  dialect: "mysql" | "postgresql";
  withSign: string;
  without: string;
}[] = [
  {
    sign: "SERIAL",
    dialect: "postgresql",
    withSign: "CREATE TABLE orders (id SERIAL PRIMARY KEY);",
    without: "CREATE TABLE orders (id int PRIMARY KEY);",
  },
  {
    sign: "JSONB",
    dialect: "postgresql",
    withSign: "CREATE TABLE orders (id int, details JSONB);",
    without: "CREATE TABLE orders (id int, details text);",
  },
  {
    sign: "a :: cast",
    dialect: "postgresql",
    withSign: "CREATE TABLE orders (id int, status varchar(20) DEFAULT 'new'::text);",
    without: "CREATE TABLE orders (id int, status varchar(20) DEFAULT 'new');",
  },
  {
    sign: "a backtick name",
    dialect: "mysql",
    withSign: "CREATE TABLE `orders` (id int);",
    without: "CREATE TABLE orders (id int);",
  },
  {
    sign: "AUTO_INCREMENT",
    dialect: "mysql",
    withSign: "CREATE TABLE orders (id int AUTO_INCREMENT PRIMARY KEY);",
    without: "CREATE TABLE orders (id int PRIMARY KEY);",
  },
  {
    sign: "ENGINE=",
    dialect: "mysql",
    withSign: "CREATE TABLE orders (id int) ENGINE=InnoDB;",
    without: "CREATE TABLE orders (id int);",
  },
];

describe("dialect detection", () => {
  for (const { sign, dialect, withSign, without } of signs) {
    test(`DB-08.1 ${sign} alone is detected as ${dialect === "mysql" ? "MySQL" : "PostgreSQL"}`, async () => {
      expect(detectSqlDialect(without)).toBeNull();
      expect(detectSqlDialect(withSign)).toBe(dialect);
      const client = startCore();
      await client.request("new", { name: "Shop", dialect: "sqlite" });
      const parsed = await client.request("import.parse", { bytes: bytesOf(withSign) });
      expect(parsed.dialect).toBe(dialect);
      client.close();
    });
  }
});

describe("the MySQL default", () => {
  const signless = "CREATE TABLE plain (id int PRIMARY KEY, name varchar(50) NOT NULL);";

  test("DB-05.2 SQL with no signs opens as MySQL", async () => {
    expect(detectSqlDialect(signless)).toBeNull();
    const client = startCore();
    await client.request("open", { bytes: bytesOf(signless), name: "plain.sql" });
    const summary = await client.request("diagram.summary", {});
    expect(summary).toMatchObject({ dialect: "mysql", tables: 1 });
    client.close();
  });

  test("DB-05.2 SQL with no signs imported into a SQLite diagram reads as MySQL", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "sqlite" });
    const parsed = await client.request("import.parse", { bytes: bytesOf(signless) });
    expect([parsed.format, parsed.dialect]).toEqual(["sql", "mysql"]);
    client.close();
  });

  test("DB-05.2 detection wins over the diagram's dialect", async () => {
    const cases: { diagramDialect: Dialect; sql: string; detected: Dialect }[] = [
      {
        diagramDialect: "mysql",
        sql: "CREATE TABLE orders (id SERIAL PRIMARY KEY, details JSONB);",
        detected: "postgresql",
      },
      {
        diagramDialect: "postgresql",
        sql: "CREATE TABLE `orders` (id int AUTO_INCREMENT PRIMARY KEY) ENGINE=InnoDB;",
        detected: "mysql",
      },
    ];
    for (const { diagramDialect, sql, detected } of cases) {
      const client = startCore();
      await client.request("new", { name: "Shop", dialect: diagramDialect });
      const parsed = await client.request("import.parse", { bytes: bytesOf(sql) });
      expect(parsed.dialect, `${sql} into a ${diagramDialect} diagram`).toBe(detected);
      client.close();
    }
  });
});
