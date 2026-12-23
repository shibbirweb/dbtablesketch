// The SQL dialect detected from the SQL itself (DB-08.1, DB-02.3 for MariaDB, DB-10.7 for SQLite,
// DB-15.6 for SQL Server) and the MySQL default when the SQL shows no signs (DB-05.2), through `detectSqlDialect` and through the core's messages.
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
      await client.request("new", { name: "Shop", dialect: "sqlserver" });
      const parsed = await client.request("import.parse", { bytes: bytesOf(withSign) });
      expect(parsed.dialect).toBe(dialect);
      client.close();
    });
  }
});

describe("MariaDB detection", () => {
  test("DB-02.3 a mariadb-dump header, a /*M! comment and a -MariaDB server version are each detected as MariaDB", () => {
    for (const sql of [
      "-- MariaDB dump 10.20-12.3.4-MariaDB, for debian-linux-gnu (aarch64)",
      "CREATE TABLE `a` (id int) /*M!100616 COMMENT='x' */;",
      "-- Server version\t12.3.4-MariaDB-ubu2404\nCREATE TABLE `a` (id int);",
      // As many PostgreSQL signs (`uuid`) as MySQL ones (the backticks).
      "-- Server version\t12.3.4-MariaDB\nCREATE TABLE `a` (id uuid);",
    ]) {
      expect(detectSqlDialect(sql), sql).toBe("mariadb");
    }
  });

  test("DB-02.3 MySQL style SQL without a MariaDB sign is still MySQL", () => {
    for (const sql of [
      "CREATE TABLE `a` (id int);",
      "ENGINE=InnoDB",
      "AUTO_INCREMENT",
      "-- mysqldump 10.13  Distrib 8.4.3",
      "/*!40101 SET NAMES utf8 */;",
      "id int UNSIGNED",
      "DEFAULT CHARSET=utf8mb4",
      "id TINYINT",
      "LOCK TABLES a WRITE;",
      // Near misses of the MariaDB signs.
      "CREATE TABLE `mariadb` (id int);",
      "CREATE TABLE `a` (id int); -- 12-mariadbs",
      "CREATE TABLE `a` (id int) /*m!100616 x */;",
      "CREATE TABLE `a` (id int) /*M! x */;",
    ]) {
      expect(detectSqlDialect(sql), sql).toBe("mysql");
    }
  });

  test("DB-02.3 a PostgreSQL dump that names MariaDB in a comment is still PostgreSQL", () => {
    const sql =
      "-- PostgreSQL database dump\n-- Moved from a MariaDB dump of 11.8.2-MariaDB\nCREATE TABLE a (id uuid, details jsonb);\nALTER TABLE a OWNER TO shop;";
    expect(detectSqlDialect(sql)).toBe("postgresql");
  });
});

describe("SQLite detection", () => {
  const sqliteSigns = [
    "CREATE TABLE a (id INTEGER PRIMARY KEY AUTOINCREMENT);",
    "CREATE TABLE a (id TEXT PRIMARY KEY) WITHOUT\n  ROWID;",
    "CREATE TABLE a (id INTEGER) STRICT;",
    "CREATE TABLE a (id INTEGER)\nstrict, without rowid;",
    "CREATE TABLE a (id INTEGER) STRICT",
    "CREATE TABLE sqlite_sequence(name,seq);",
    "PRAGMA foreign_keys=OFF;",
  ];

  test("DB-10.7 each of SQLite's signs alone is detected as SQLite", () => {
    for (const sql of sqliteSigns) {
      expect(detectSqlDialect(sql), sql).toBe("sqlite");
    }
  });

  test("DB-10.7 signs of other dialects that SQLite reads too do not argue against it", () => {
    const alsoRead =
      "CREATE TABLE `b` (`at` DATETIME, `size` INT UNSIGNED, `key` UUID, `body` JSONB);";
    for (const sql of sqliteSigns) {
      expect(detectSqlDialect(`${alsoRead}\n${sql}`), sql).toBe("sqlite");
    }
  });

  test("DB-10.7 a dump of another database that names a SQLite sign keeps its dialect", () => {
    const sqliteText = "INSERT INTO notes VALUES ('sqlite_sequence', 'AUTOINCREMENT');";
    for (const [sql, dialect] of [
      [`-- MySQL dump 10.13 (mysqldump)\n${sqliteText}`, "mysql"],
      [`CREATE TABLE notes (id int AUTO_INCREMENT);\n${sqliteText}`, "mysql"],
      [`CREATE TABLE notes (id int) ENGINE=InnoDB;\n${sqliteText}`, "mysql"],
      [`/*!40101 SET NAMES utf8 */;\n${sqliteText}`, "mysql"],
      [`CREATE TABLE \`notes\` (id int) /*M!100616 x */;\n${sqliteText}`, "mariadb"],
      [`-- PostgreSQL database dump\n${sqliteText}`, "postgresql"],
      [`CREATE TYPE mood AS ENUM ('ok');\n${sqliteText}`, "postgresql"],
      [`ALTER TABLE notes OWNER TO shop;\n${sqliteText}`, "postgresql"],
      [`SELECT 'a'::text;\n${sqliteText}`, "postgresql"],
      [`SELECT nextval('notes_id');\n${sqliteText}`, "postgresql"],
    ] as const) {
      expect(detectSqlDialect(sql), sql).toBe(dialect);
    }
  });

  test("DB-10.7 a PostgreSQL function that is STRICT stays PostgreSQL", () => {
    const sql =
      "CREATE TABLE a (details jsonb);\nCREATE FUNCTION f(a integer) RETURNS integer LANGUAGE sql IMMUTABLE STRICT AS $$ SELECT 1 $$;";
    expect(detectSqlDialect(sql)).toBe("postgresql");
  });

  test("near misses of SQLite's signs show no SQLite", () => {
    for (const sql of [
      "CREATE TABLE a (autoincremented int);",
      "CREATE TABLE a (without_rowid int);",
      "CREATE TABLE a (strict int);",
      "CREATE TABLE my_sqlite_sequence (id int);",
      "CREATE TABLE a (pragma);",
    ]) {
      expect(detectSqlDialect(sql), sql).toBeNull();
    }
  });
});

describe("SQL Server detection", () => {
  const sqlserverSigns = [
    "CREATE TABLE a (name NVARCHAR(50));",
    "CREATE TABLE a (id int IDENTITY(1,1));",
    "CREATE TABLE a (id int identity (1, 1));",
    "CREATE TABLE [a] (id int);",
    "ALTER TABLE dbo.[a] ADD size int;",
    "CREATE TABLE a (id int)\nGO",
    "CREATE TABLE a (id int)\r\n  go 2 -- twice\r\nSELECT 1",
    "CREATE TABLE a (id UNIQUEIDENTIFIER);",
    "CREATE TABLE a (at DATETIME2);",
    "CREATE TABLE a (id int PRIMARY KEY NONCLUSTERED);",
    "SET ANSI_NULLS ON",
    "EXEC sp_addextendedproperty N'MS_Description', N'A', N'SCHEMA', N'dbo';",
  ];

  test("DB-15.6 each of SQL Server's signs is detected, beside a type MySQL has too", () => {
    for (const sql of sqlserverSigns) {
      expect(detectSqlDialect(sql), sql).toBe("sqlserver");
      expect(detectSqlDialect(`CREATE TABLE b (at DATETIME, size TINYINT);\n${sql}`), sql).toBe(
        "sqlserver",
      );
    }
  });

  test("DB-15.6 SQL of another dialect that holds one of the signs keeps its dialect", () => {
    for (const [sql, dialect] of [
      ["CREATE TABLE `a` (name NVARCHAR(50));", "mysql"],
      ["CREATE TABLE a (name NVARCHAR(50)) ENGINE=InnoDB;", "mysql"],
      ["CREATE TABLE a (id INT AUTO_INCREMENT, name NVARCHAR(50));", "mysql"],
      ["CREATE TABLE [a] ([id] INTEGER PRIMARY KEY AUTOINCREMENT, [n] NVARCHAR(9));", "sqlite"],
      ["ALTER TABLE a ALTER id ADD GENERATED ALWAYS AS IDENTITY (START WITH 1);", "postgresql"],
      ["CREATE TABLE a (tags text[] DEFAULT ARRAY[1]::text[], more jsonb);", "postgresql"],
      ["-- PostgreSQL database dump\nCOPY a FROM stdin;\ngo\n\\.", "postgresql"],
    ] as const) {
      expect(detectSqlDialect(sql), sql).toBe(dialect);
    }
  });

  test("DB-15.6 a script of SQL Server that names a SQLite sign in its rows stays SQL Server", () => {
    const sql =
      "CREATE TABLE [a] ([id] [int] IDENTITY(1,1))\nGO\nINSERT [a] VALUES (N'PRAGMA foreign_keys')";
    expect(detectSqlDialect(sql)).toBe("sqlserver");
  });

  test("near misses of SQL Server's signs show no SQL Server", () => {
    for (const sql of [
      "CREATE TABLE a (nvarchars int);",
      "CREATE TABLE a (identity int);",
      "CREATE TABLE a (go int);",
      "GOTO a",
      "SELECT '$.a[0]';",
      "CREATE TABLE a (datetime22 int);",
    ]) {
      expect(detectSqlDialect(sql), sql).toBeNull();
    }
  });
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

  test("DB-05.2 SQL with no signs imported into a SQL Server diagram reads as SQL Server", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "sqlserver" });
    const parsed = await client.request("import.parse", { bytes: bytesOf(signless) });
    expect([parsed.format, parsed.dialect]).toEqual(["sql", "sqlserver"]);
    client.close();
  });

  test("DB-05.2 SQL with no signs imported into a SQLite diagram reads as SQLite", async () => {
    const client = startCore();
    await client.request("new", { name: "Shop", dialect: "sqlite" });
    const parsed = await client.request("import.parse", { bytes: bytesOf(signless) });
    expect([parsed.format, parsed.dialect]).toEqual(["sql", "sqlite"]);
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
