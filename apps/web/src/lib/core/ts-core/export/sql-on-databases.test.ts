// EX-02.2: the SQL the exporter writes runs without errors on real databases. CI's `sql` job
// starts each database of its matrix (.github/workflows/ci.yml, the one list of supported
// versions) as a service container and sets the variables below; without them every test is skipped.
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import shopMysqlDump from "../import/sql/fixtures/shop-mysql.sql?raw";
import shopPostgresqlDump from "../import/sql/fixtures/shop-postgresql.sql?raw";
import chinookMysqlDump from "../import/sql/fixtures/real-dumps/chinook/mysql.sql?raw";
import chinookPostgresqlDump from "../import/sql/fixtures/real-dumps/chinook/postgresql.sql?raw";
import mediawikiMysqlDump from "../import/sql/fixtures/real-dumps/mediawiki/mysql.sql?raw";
import sakilaMysqlDump from "../import/sql/fixtures/real-dumps/sakila/mysql.sql?raw";
import { createTypescriptCore } from "../index";

type ExportDialect = "mysql" | "postgresql";

type ExportFixture = { slug: string; dialect: ExportDialect; sql: string };

const databaseContainer = process.env.SQL_DATABASE_CONTAINER ?? "";
const databaseDialect = process.env.SQL_DATABASE_DIALECT ?? "";
const databaseName = process.env.SQL_DATABASE_NAME ?? "a database";

const exportFixtures: ExportFixture[] = [
  { slug: "shop_mysql", dialect: "mysql", sql: shopMysqlDump },
  { slug: "shop_postgresql", dialect: "postgresql", sql: shopPostgresqlDump },
  { slug: "sakila_mysql", dialect: "mysql", sql: sakilaMysqlDump },
  { slug: "mediawiki_mysql", dialect: "mysql", sql: mediawikiMysqlDump },
  { slug: "chinook_mysql", dialect: "mysql", sql: chinookMysqlDump },
  { slug: "chinook_postgresql", dialect: "postgresql", sql: chinookPostgresqlDump },
  // Left out (core-handoff D8): pagila and adventureworks type columns with domains (`year`,
  // `"Flag"`, `"Name"`), which the importer skips on purpose (IM-05.5), so their export cannot
  // run on a database without those domains. Both ran once the domains were created first.
];

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** The container's own client, so its version always matches the server. */
function clientCommand(dialect: string): string[] {
  return dialect === "mysql"
    ? ["mysql", "--user=root", "--password=root", "--batch"]
    : ["psql", "--username=postgres", "--set=ON_ERROR_STOP=1", "--quiet"];
}

function scriptInFreshDatabase(
  dialect: ExportDialect,
  freshDatabaseName: string,
  sql: string,
): string {
  return dialect === "mysql"
    ? `CREATE DATABASE ${freshDatabaseName};\nUSE ${freshDatabaseName};\n${sql}`
    : `CREATE DATABASE ${freshDatabaseName};\n\\connect ${freshDatabaseName}\n${sql}`;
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
    test.skipIf(!databaseContainer)(
      `EX-02.2 the exported SQL of ${fixture.slug} runs on ${databaseName}`,
      async () => {
        const client = new CoreClient(inProcessTransport(createTypescriptCore()));
        await client.request("open", { bytes: bytesOf(fixture.sql), name: fixture.slug });
        const exported = await client.request("export", {
          format: "sql",
          scope: "all",
          options: {},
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
      `EX-02.2 the exported SQL of ${fixture.slug} with every option runs twice on ${databaseName}`,
      async () => {
        const client = new CoreClient(inProcessTransport(createTypescriptCore()));
        await client.request("open", { bytes: bytesOf(fixture.sql), name: fixture.slug });
        const exported = await client.request("export", {
          format: "sql",
          scope: "all",
          options: {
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
