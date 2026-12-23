// The Laravel app of apps/web/tests/laravel (see its README) on an empty database of its own
// (../database-under-test.ts), and the schema its migrations made there (EX-03.5, EX-04.5). For
// tests.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { expect } from "vitest";

import { CoreClient } from "../../../core-client";
import { createTypescriptCore } from "../../index";
import {
  clientCommand,
  databaseName,
  databasePort,
  isSqlite,
  runInContainer,
  runProgram,
  type ProgramRun,
} from "../database-under-test";
import { schemaOutline, type SchemaOutline } from "./schema-outline";

/** The dialects Laravel migrations are written for (`laravelDialects`). */
export const testedDialects = ["mysql", "mariadb", "postgresql", "sqlite"] as const;
export type TestedDialect = (typeof testedDialects)[number];

const fixturesFolder = new URL(
  "../../../../../../../../packages/core-protocol/fixtures/",
  import.meta.url,
);
const artisanFile = fileURLToPath(
  new URL("../../../../../../tests/laravel/artisan", import.meta.url),
);

export function readFixture<Fixture>(path: string): Fixture {
  return JSON.parse(readFileSync(new URL(path, fixturesFolder), "utf8")) as Fixture;
}

/** An empty database of its own for one fixture, and the Laravel app's settings for it. */
export type FreshDatabase = {
  /** Its name, on SQLite the path of its file. */
  name: string;
  dialect: TestedDialect;
  environment: Record<string, string>;
};

export function expectSuccess(run: ProgramRun): string {
  expect(run.exitCode, run.output).toBe(0);
  return run.output;
}

/** Makes the database; `folder` is where SQLite's file goes. */
export function freshDatabase(name: string, dialect: TestedDialect, folder: string): FreshDatabase {
  const environment = {
    APP_ENV: "testing",
    APP_KEY: `base64:${"A".repeat(43)}=`,
    // Laravel's names of the drivers.
    DB_CONNECTION: dialect === "postgresql" ? "pgsql" : dialect,
  };
  if (isSqlite) {
    const file = join(folder, "database.sqlite");
    writeFileSync(file, "");
    return { name: file, dialect, environment: { ...environment, DB_DATABASE: file } };
  }
  expectSuccess(runInContainer(clientCommand(dialect), `CREATE DATABASE ${name};\n`));
  const isPostgresql = dialect === "postgresql";
  return {
    name,
    dialect,
    environment: {
      ...environment,
      DB_HOST: "127.0.0.1",
      DB_PORT: databasePort,
      DB_DATABASE: name,
      DB_USERNAME: isPostgresql ? "postgres" : "root",
      DB_PASSWORD: isPostgresql ? "postgres" : "root",
    },
  };
}

/** Runs an artisan command in a folder, where Blueprint reads and writes its files. */
export function runArtisan(
  commandArguments: readonly string[],
  { environment }: FreshDatabase,
  folder: string,
): string {
  const output = expectSuccess(
    runProgram("php", [artisanFile, ...commandArguments], { folder, environment }),
  );
  // The job's log shows what ran.
  console.log(`${databaseName}: php artisan ${commandArguments.join(" ")}\n${output}`);
  return output;
}

/** Runs the migrations of a folder, or rolls them back; gives the names of the ones that ran. */
export function runMigrations(
  command: "migrate" | "migrate:rollback",
  database: FreshDatabase,
  folder: string,
): string[] {
  const migrationsFolder = join(folder, "database/migrations");
  const output = runArtisan(
    [command, "--realpath", `--path=${migrationsFolder}`, "--force"],
    database,
    folder,
  );
  // A name may have spaces, as its table's has, and a long one has no dots behind it.
  return [...output.matchAll(/^\s*(\d{4}_.+?) [ .].*DONE\s*$/gm)].map(([, name]) => name!);
}

/** The schema as the database's own tool writes it. */
export function dumpedSchema({ name, dialect }: FreshDatabase): string {
  switch (dialect) {
    case "sqlite":
      return expectSuccess(runProgram("sqlite3", [name, ".schema"]));
    case "postgresql":
      return expectSuccess(
        runInContainer(["pg_dump", "--username=postgres", "--schema-only", name]),
      );
    case "mysql":
    case "mariadb": {
      const program = dialect === "mysql" ? "mysqldump" : "mariadb-dump";
      return expectSuccess(
        runInContainer([program, "--user=root", "--password=root", "--no-data", name]),
      );
    }
  }
}

/** The database's schema as the core imports its dump. */
export async function importedDiagram(database: FreshDatabase): Promise<Diagram> {
  const { dialect } = database;
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("new", { name: "Migrated", dialect });
  const parsed = await client.request("import.parse", {
    bytes: new TextEncoder().encode(dumpedSchema(database)).buffer as ArrayBuffer,
    dialect,
  });
  await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  client.close();
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

/** The outline without Laravel's own table of the migrations that ran. */
export function outlineWithoutMigrations(diagram: Diagram): SchemaOutline {
  const outline = schemaOutline(diagram);
  expect(Object.keys(outline.tables)).toContain("migrations");
  delete outline.tables.migrations;
  return outline;
}
