// EX-02.2, CO-20.4, DB-11.2 (MariaDB), DB-10.5 (SQLite), DB-15.7 (SQL Server): the SQL the exporter writes runs without errors on
// real databases (./database-under-test.ts). Without a database every test is skipped.
import { readFileSync } from "node:fs";

import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import libraryMariadbDump from "../import/sql/fixtures/mariadb-dump/library.sql?raw";
import shopMysqlDump from "../import/sql/fixtures/shop-mysql.sql?raw";
import quotedTypesScript from "../import/sql/fixtures/quoted-types/postgresql.sql?raw";
import shopPostgresqlDump from "../import/sql/fixtures/shop-postgresql.sql?raw";
import adventureworksPostgresqlDump from "../import/sql/fixtures/real-dumps/adventureworks/postgresql.sql?raw";
import chinookMysqlDump from "../import/sql/fixtures/real-dumps/chinook/mysql.sql?raw";
import chinookPostgresqlDump from "../import/sql/fixtures/real-dumps/chinook/postgresql.sql?raw";
import mediawikiMysqlDump from "../import/sql/fixtures/real-dumps/mediawiki/mysql.sql?raw";
import sakilaMysqlDump from "../import/sql/fixtures/real-dumps/sakila/mysql.sql?raw";
import adventureworksScript from "../import/sql/fixtures/sqlserver-scripts/adventureworks.sql?raw";
import librarySqliteSchema from "../import/sql/fixtures/sqlite-schema/library.sql?raw";
import { createTypescriptCore } from "../index";
import {
  checkFixtureDialects,
  checkFixtureScript,
  checkRows,
  insertProduct,
} from "./check-constraint-fixtures";
import {
  clientCommand,
  databaseDialect,
  databaseName,
  hasDatabase,
  isSqlite,
  runInContainer,
  runProgram,
  type ProgramRun,
  type TestedDialect,
} from "./database-under-test";
import { mariadbHardCases } from "./mariadb-hard-cases";
import { schemaFixtureScript } from "./schema-fixtures";
import { sqliteHardCases } from "./sqlite-hard-cases";
import { sqlserverHardCases } from "./sqlserver-hard-cases";

type ExportFixture = {
  slug: string;
  dialect: TestedDialect;
  /** What the core opens: a dump's SQL, or an encoded diagram. */
  source: string | ArrayBuffer;
  /** The criterion it proves, where it is not its dialect's. */
  criterion?: string;
  /** Writes the sample rows too. */
  hasRecords?: boolean;
  /** SQL that runs once before the export: the types its columns have and a diagram does not. */
  typesMadeFirst?: string;
};

/** The criterion a dialect's runs prove, where it is not EX-02.2. */
const criterionOfDialect: Partial<Record<TestedDialect, string>> = {
  mariadb: "DB-11.2",
  sqlite: "DB-10.5",
  sqlserver: "DB-15.7",
};

/** The dialects that run DDL in a transaction, so "every option" has one. */
const transactionalDialects: readonly TestedDialect[] = ["postgresql", "sqlite", "sqlserver"];

/**
 * The domains of a PostgreSQL script, which the importer skips on purpose (IM-05.5), with the
 * schemas they may be in and the extensions whose functions its defaults call.
 */
function domainsOf(script: string): string {
  const statements = script.match(/^CREATE (SCHEMA|EXTENSION|DOMAIN) [^;]+;$/gm) ?? [];
  return statements
    .map((statement) => statement.replace(/^CREATE SCHEMA /, "CREATE SCHEMA IF NOT EXISTS "))
    .join("\n");
}

/**
 * The online shop in a dialect, with what some databases refuse: an enum without values, a table
 * without columns and a SET NULL on a column that is never null (EX-02.2).
 */
function onlineShop(dialect: TestedDialect): ArrayBuffer {
  const file = new URL(
    `../../../../../../../packages/core-protocol/fixtures/online-shop/${dialect}.dbts.json`,
    import.meta.url,
  );
  return bytesOf(readFileSync(file, "utf8"));
}

const exportFixtures: ExportFixture[] = [
  { slug: "shop_mysql", dialect: "mysql", source: shopMysqlDump },
  { slug: "shop_postgresql", dialect: "postgresql", source: shopPostgresqlDump },
  { slug: "sakila_mysql", dialect: "mysql", source: sakilaMysqlDump },
  { slug: "mediawiki_mysql", dialect: "mysql", source: mediawikiMysqlDump },
  { slug: "chinook_mysql", dialect: "mysql", source: chinookMysqlDump },
  { slug: "chinook_postgresql", dialect: "postgresql", source: chinookPostgresqlDump },
  {
    slug: "quoted_types_postgresql",
    dialect: "postgresql",
    source: quotedTypesScript,
    typesMadeFirst: domainsOf(quotedTypesScript),
  },
  {
    slug: "adventureworks_postgresql",
    dialect: "postgresql",
    source: adventureworksPostgresqlDump,
    typesMadeFirst: domainsOf(adventureworksPostgresqlDump),
  },
  {
    slug: "schemas_postgresql",
    dialect: "postgresql",
    source: schemaFixtureScript("postgresql"),
    criterion: "DB-09.6",
  },
  {
    slug: "schemas_sqlserver",
    dialect: "sqlserver",
    source: schemaFixtureScript("sqlserver"),
    criterion: "DB-09.6",
  },
  { slug: "library_mariadb", dialect: "mariadb", source: libraryMariadbDump },
  {
    slug: "hard_cases_mariadb",
    dialect: "mariadb",
    source: encodeDocument(mariadbHardCases()),
    hasRecords: true,
  },
  { slug: "library_sqlite", dialect: "sqlite", source: librarySqliteSchema },
  {
    slug: "hard_cases_sqlite",
    dialect: "sqlite",
    source: encodeDocument(sqliteHardCases()),
    hasRecords: true,
  },
  { slug: "online_shop_mysql", dialect: "mysql", source: onlineShop("mysql") },
  { slug: "online_shop_mariadb", dialect: "mariadb", source: onlineShop("mariadb") },
  { slug: "online_shop_sqlite", dialect: "sqlite", source: onlineShop("sqlite") },
  { slug: "online_shop_sqlserver", dialect: "sqlserver", source: onlineShop("sqlserver") },
  { slug: "adventureworks_sqlserver", dialect: "sqlserver", source: adventureworksScript },
  {
    slug: "hard_cases_sqlserver",
    dialect: "sqlserver",
    source: encodeDocument(sqlserverHardCases()),
    hasRecords: true,
  },
  // Left out (core-handoff D8): pagila types columns with domains (`year`) that the importer skips
  // on purpose (IM-05.5). It ran once the domains were created first.
];

function bytesOf(source: string | ArrayBuffer): ArrayBuffer {
  // A copy of an encoded diagram, since the core may take over the bytes it is sent.
  return typeof source === "string"
    ? (new TextEncoder().encode(source).buffer as ArrayBuffer)
    : source.slice(0);
}

function scriptInFreshDatabase(
  dialect: TestedDialect,
  freshDatabaseName: string,
  sql: string,
): string {
  if (dialect === "sqlite") {
    // Each run has an empty database in memory; the check lists every row that breaks a key.
    return `PRAGMA foreign_keys = ON;\n${sql}\nPRAGMA foreign_key_check;\n`;
  }
  if (dialect === "sqlserver") {
    return `CREATE DATABASE ${freshDatabaseName};\nGO\nUSE ${freshDatabaseName};\nGO\n${sql}`;
  }
  return dialect === "postgresql"
    ? `CREATE DATABASE ${freshDatabaseName};\n\\connect ${freshDatabaseName}\n${sql}`
    : `CREATE DATABASE ${freshDatabaseName};\nUSE ${freshDatabaseName};\n${sql}`;
}

function runOnDatabase(script: string): ProgramRun {
  return isSqlite
    ? runProgram("sqlite3", ["-bail", ":memory:"], { input: script })
    : runInContainer(clientCommand(databaseDialect), script);
}

/** Runs the script and expects no error, and in SQLite no output: no row breaks a foreign key. */
function expectRunsCleanly(script: string): void {
  const result = runOnDatabase(script);
  expect(result.exitCode, result.output).toBe(0);
  if (isSqlite) {
    expect(result.output).toBe("");
  }
}

describe("SQL export on real databases", () => {
  // Without a database every fixture is listed and skipped, so the file always has tests.
  const fixtures = exportFixtures.filter(
    (fixture) => !hasDatabase || fixture.dialect === databaseDialect,
  );
  for (const fixture of fixtures) {
    const criterion = fixture.criterion ?? criterionOfDialect[fixture.dialect] ?? "EX-02.2";
    test.skipIf(!hasDatabase)(
      `${criterion} the exported SQL of ${fixture.slug} runs on ${databaseName}`,
      async () => {
        const client = new CoreClient(inProcessTransport(createTypescriptCore()));
        await client.request("open", { bytes: bytesOf(fixture.source), name: fixture.slug });
        const exported = await client.request("export", {
          format: "sql",
          scope: "all",
          options: { include_records: fixture.hasRecords ?? false },
        });
        const exportedSql = new TextDecoder().decode(exported.bytes);
        expectRunsCleanly(
          scriptInFreshDatabase(
            fixture.dialect,
            `export_${fixture.slug}`,
            `${fixture.typesMadeFirst ?? ""}\n${exportedSql}`,
          ),
        );
        client.close();
      },
      60_000,
    );

    test.skipIf(!hasDatabase)(
      `${criterion} the exported SQL of ${fixture.slug} with every option runs twice on ${databaseName}`,
      async () => {
        const client = new CoreClient(inProcessTransport(createTypescriptCore()));
        await client.request("open", { bytes: bytesOf(fixture.source), name: fixture.slug });
        const exported = await client.request("export", {
          format: "sql",
          scope: "all",
          options: {
            include_records: fixture.hasRecords ?? false,
            include_drop_statements: true,
            include_comments: true,
            wrap_in_transaction: transactionalDialects.includes(fixture.dialect),
          },
        });
        const exportedSql = new TextDecoder().decode(exported.bytes);
        // The second run starts with the tables of the first in place, so the drops must clear them.
        expectRunsCleanly(
          scriptInFreshDatabase(
            fixture.dialect,
            `export_twice_${fixture.slug}`,
            `${fixture.typesMadeFirst ?? ""}\n${exportedSql}\n${exportedSql}`,
          ),
        );
        client.close();
      },
      60_000,
    );
  }

  const checkedDialects = checkFixtureDialects.filter(
    (dialect) => !hasDatabase || dialect === databaseDialect,
  );
  for (const dialect of checkedDialects) {
    const scriptWithRow = async (databaseSuffix: string, row: string) => {
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      await client.request("open", { bytes: checkFixtureScript(dialect), name: "products.sql" });
      const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
      client.close();
      return scriptInFreshDatabase(
        dialect,
        `export_checks_${databaseSuffix}`,
        `${new TextDecoder().decode(exported.bytes)}\n${insertProduct(row)}\n`,
      );
    };

    test.skipIf(!hasDatabase)(
      `CO-20.4 the exported checks of ${dialect} accept a good row on ${databaseName}`,
      async () => {
        expectRunsCleanly(await scriptWithRow("accepted", checkRows.accepted_row));
      },
      60_000,
    );

    for (const [position, { check, row }] of checkRows.refused_rows.entries()) {
      test.skipIf(!hasDatabase)(
        `CO-20.4 a row that breaks ${check} of ${dialect} is refused on ${databaseName}`,
        async () => {
          const result = runOnDatabase(await scriptWithRow(`refused_${position}`, row));
          expect(result.exitCode, result.output).not.toBe(0);
          // MariaDB says "CONSTRAINT `name` failed", the others name a check constraint.
          expect(result.output).toMatch(/check constraint|constraint .+ failed/i);
        },
        60_000,
      );
    }
  }

  test.skipIf(!isSqlite)(
    `DB-10.5 a row breaking a foreign key is refused on ${databaseName}`,
    async () => {
      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      await client.request("open", { bytes: encodeDocument(sqliteHardCases()), name: "Loans" });
      const exported = await client.request("export", {
        format: "sql",
        scope: "all",
        options: { include_records: true },
      });
      client.close();
      const exportedSql = new TextDecoder().decode(exported.bytes);
      const result = runOnDatabase(
        `PRAGMA foreign_keys = ON;\n${exportedSql}\nUPDATE "loans" SET "member_id" = 99;\n`,
      );
      expect(result.exitCode).toBe(1);
      expect(result.output).toContain("FOREIGN KEY constraint failed");
    },
  );
});
