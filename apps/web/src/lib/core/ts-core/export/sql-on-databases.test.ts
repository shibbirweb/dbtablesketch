// EX-02.2, DB-11.2 (MariaDB): the SQL the exporter writes runs without errors on real databases.
// CI's `sql` job starts each database of its matrix (.github/workflows/ci.yml, the one list of
// supported versions) as a service container and sets the variables below; without them every test
// is skipped.
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import libraryMariadbDump from "../import/sql/fixtures/mariadb-dump/library.sql?raw";
import shopMysqlDump from "../import/sql/fixtures/shop-mysql.sql?raw";
import shopPostgresqlDump from "../import/sql/fixtures/shop-postgresql.sql?raw";
import chinookMysqlDump from "../import/sql/fixtures/real-dumps/chinook/mysql.sql?raw";
import chinookPostgresqlDump from "../import/sql/fixtures/real-dumps/chinook/postgresql.sql?raw";
import mediawikiMysqlDump from "../import/sql/fixtures/real-dumps/mediawiki/mysql.sql?raw";
import sakilaMysqlDump from "../import/sql/fixtures/real-dumps/sakila/mysql.sql?raw";
import { createTypescriptCore } from "../index";
import { mariadbHardCases } from "./mariadb-hard-cases";

type ExportDialect = "mysql" | "mariadb" | "postgresql";

type ExportFixture = {
  slug: string;
  dialect: ExportDialect;
  /** What the core opens: a dump's SQL, or an encoded diagram. */
  source: string | ArrayBuffer;
  /** Writes the sample rows too. */
  hasRecords?: boolean;
};

const databaseContainer = process.env.SQL_DATABASE_CONTAINER ?? "";
const databaseDialect = process.env.SQL_DATABASE_DIALECT ?? "";
const databaseName = process.env.SQL_DATABASE_NAME ?? "a database";

const exportFixtures: ExportFixture[] = [
  { slug: "shop_mysql", dialect: "mysql", source: shopMysqlDump },
  { slug: "shop_postgresql", dialect: "postgresql", source: shopPostgresqlDump },
  { slug: "sakila_mysql", dialect: "mysql", source: sakilaMysqlDump },
  { slug: "mediawiki_mysql", dialect: "mysql", source: mediawikiMysqlDump },
  { slug: "chinook_mysql", dialect: "mysql", source: chinookMysqlDump },
  { slug: "chinook_postgresql", dialect: "postgresql", source: chinookPostgresqlDump },
  { slug: "library_mariadb", dialect: "mariadb", source: libraryMariadbDump },
  {
    slug: "hard_cases_mariadb",
    dialect: "mariadb",
    source: encodeDocument(mariadbHardCases()),
    hasRecords: true,
  },
  // Left out (core-handoff D8): pagila and adventureworks type columns with domains (`year`,
  // `"Flag"`, `"Name"`), which the importer skips on purpose (IM-05.5), so their export cannot
  // run on a database without those domains. Both ran once the domains were created first.
];

function bytesOf(source: string | ArrayBuffer): ArrayBuffer {
  // A copy of an encoded diagram, since the core may take over the bytes it is sent.
  return typeof source === "string"
    ? (new TextEncoder().encode(source).buffer as ArrayBuffer)
    : source.slice(0);
}

/** The container's own client, so its version always matches the server. */
function clientCommand(dialect: string): string[] {
  if (dialect === "postgresql") {
    return ["psql", "--username=postgres", "--set=ON_ERROR_STOP=1", "--quiet"];
  }
  // MariaDB's image has its own client and no `mysql`.
  const clientName = dialect === "mariadb" ? "mariadb" : "mysql";
  return [clientName, "--user=root", "--password=root", "--batch"];
}

function scriptInFreshDatabase(
  dialect: ExportDialect,
  freshDatabaseName: string,
  sql: string,
): string {
  return dialect === "postgresql"
    ? `CREATE DATABASE ${freshDatabaseName};\n\\connect ${freshDatabaseName}\n${sql}`
    : `CREATE DATABASE ${freshDatabaseName};\nUSE ${freshDatabaseName};\n${sql}`;
}

function runOnDatabase(script: string): { exitCode: number; output: string } {
  const run = spawnSync(
    "docker",
    ["exec", "--interactive", databaseContainer, ...clientCommand(databaseDialect)],
    { input: script, encoding: "utf8" },
  );
  return {
    exitCode: run.status ?? 1,
    output: `${run.stdout ?? ""}${run.stderr ?? ""}${run.error?.message ?? ""}`,
  };
}

describe("SQL export on real databases", () => {
  // Without a database every fixture is listed and skipped, so the file always has tests.
  const fixtures = exportFixtures.filter(
    (fixture) => !databaseContainer || fixture.dialect === databaseDialect,
  );
  for (const fixture of fixtures) {
    const criterion = fixture.dialect === "mariadb" ? "DB-11.2" : "EX-02.2";
    test.skipIf(!databaseContainer)(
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
        const result = runOnDatabase(
          scriptInFreshDatabase(fixture.dialect, `export_${fixture.slug}`, exportedSql),
        );
        expect(result.exitCode, result.output).toBe(0);
        client.close();
      },
      60_000,
    );

    test.skipIf(!databaseContainer)(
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
            wrap_in_transaction: fixture.dialect === "postgresql",
          },
        });
        const exportedSql = new TextDecoder().decode(exported.bytes);
        // The second run starts with the tables of the first in place, so the drops must clear them.
        const result = runOnDatabase(
          scriptInFreshDatabase(
            fixture.dialect,
            `export_twice_${fixture.slug}`,
            `${exportedSql}\n${exportedSql}`,
          ),
        );
        expect(result.exitCode, result.output).toBe(0);
        client.close();
      },
      60_000,
    );
  }
});
