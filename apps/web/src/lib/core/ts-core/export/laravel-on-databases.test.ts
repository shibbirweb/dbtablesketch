// EX-03.5: the golden Laravel migrations run in a Laravel 13 app (apps/web/tests/laravel, see its
// README) on a real database (./database-under-test.ts), make the schema of the diagram they came
// from and roll back. Without a database every test is skipped.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import {
  clientCommand,
  databaseDialect,
  databaseName,
  databasePort,
  hasDatabase,
  isSqlite,
  runInContainer,
  runProgram,
  type ProgramRun,
} from "./database-under-test";
import { scopedDocument } from "./export-scope";
import type { ExportedFile } from "./exporter";
import { asLaravelMakesIt } from "./laravel/as-laravel-makes-it";
import { schemaOutline } from "./laravel/schema-outline";

/** The dialects with migrations (`laravelDialects`). */
type TestedDialect = Exclude<Diagram["dialect"], "sqlserver">;

const fixturesFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/",
  import.meta.url,
);
const laravelAppFolder = fileURLToPath(new URL("../../../../../tests/laravel/", import.meta.url));

type MigrationsFixture = {
  /** The golden file's name, `laravel-<name>.json`. */
  name: string;
  dialect: TestedDialect;
  /** The diagram it was exported from. */
  diagramPath: string;
  scope: Scope;
};

const testedDialects = ["mysql", "mariadb", "postgresql", "sqlite"] as const;

const migrationsFixtures: MigrationsFixture[] = [
  ...testedDialects.flatMap((dialect): MigrationsFixture[] => [
    {
      name: `online-shop-${dialect}`,
      dialect,
      diagramPath: `online-shop/${dialect}.dbts.json`,
      scope: "all",
    },
    {
      name: `hard-cases-${dialect}`,
      dialect,
      diagramPath: `export-files/diagrams/laravel-hard-cases-${dialect}.dbts.json`,
      scope: "all",
    },
  ]),
  {
    name: "two-tables-mysql",
    dialect: "mysql",
    diagramPath: "online-shop/mysql.dbts.json",
    scope: { ids: ["orders", "order_items"] },
  },
];

function readFixture<Fixture>(path: string): Fixture {
  return JSON.parse(readFileSync(new URL(path, fixturesFolder), "utf8")) as Fixture;
}

/** An empty database of its own for one fixture, and the Laravel app's settings for it. */
type FreshDatabase = { name: string; environment: Record<string, string> };

function expectSuccess(run: ProgramRun): string {
  expect(run.exitCode, run.output).toBe(0);
  return run.output;
}

function freshDatabase(fixture: MigrationsFixture, folder: string): FreshDatabase {
  // Laravel's names of the drivers.
  const connection = fixture.dialect === "postgresql" ? "pgsql" : fixture.dialect;
  const environment = {
    APP_ENV: "testing",
    APP_KEY: `base64:${"A".repeat(43)}=`,
    DB_CONNECTION: connection,
  };
  if (isSqlite) {
    const file = join(folder, "database.sqlite");
    writeFileSync(file, "");
    return { name: file, environment: { ...environment, DB_DATABASE: file } };
  }
  const name = `laravel_${fixture.name.replaceAll("-", "_")}`;
  expectSuccess(runInContainer(clientCommand(fixture.dialect), `CREATE DATABASE ${name};\n`));
  const isPostgresql = fixture.dialect === "postgresql";
  return {
    name,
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

/** The schema as the database's own tool writes it. */
function dumpedSchema(dialect: TestedDialect, { name }: FreshDatabase): string {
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

/** The dump as the core imports it, without Laravel's own table of the migrations that ran. */
async function importedOutline(dialect: TestedDialect, dump: string) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("new", { name: "Migrated", dialect });
  const parsed = await client.request("import.parse", {
    bytes: new TextEncoder().encode(dump).buffer as ArrayBuffer,
    dialect,
  });
  await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "keep_both" });
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  client.close();
  const outline = schemaOutline(JSON.parse(new TextDecoder().decode(bytes)) as Diagram);
  expect(Object.keys(outline.tables)).toContain("migrations");
  delete outline.tables.migrations;
  return outline;
}

describe("Laravel migrations on real databases", () => {
  let temporaryFolder = "";

  beforeAll(() => {
    temporaryFolder = mkdtempSync(join(tmpdir(), "laravel-on-databases-"));
  });

  afterAll(() => {
    rmSync(temporaryFolder, { recursive: true, force: true });
  });

  // Without a database every fixture is listed and skipped, so the file always has tests.
  const fixtures = migrationsFixtures.filter(
    ({ dialect }) => !hasDatabase || dialect === databaseDialect,
  );
  for (const fixture of fixtures) {
    test.skipIf(!hasDatabase)(
      `EX-03.5 the Laravel migrations of ${fixture.name} run and roll back on ${databaseName}`,
      async () => {
        const folder = join(temporaryFolder, fixture.name);
        const files = readFixture<ExportedFile[]>(`export-files/laravel-${fixture.name}.json`);
        for (const { path, text } of files) {
          mkdirSync(dirname(join(folder, path)), { recursive: true });
          writeFileSync(join(folder, path), text);
        }
        const migrationNames = files.map(({ path }) => path.replace(/^.*\/|\.php$/g, ""));
        const database = freshDatabase(fixture, folder);
        const runArtisan = (command: string) => {
          const migrationsFolder = join(folder, "database/migrations");
          const output = expectSuccess(
            runProgram(
              "php",
              ["artisan", command, "--realpath", `--path=${migrationsFolder}`, "--force"],
              { folder: laravelAppFolder, environment: database.environment },
            ),
          );
          // The job's log shows what ran.
          console.log(`${databaseName}: php artisan ${command}, ${fixture.name}\n${output}`);
          const doneNames = [...output.matchAll(/^\s*(\d{4}_\S+) .*DONE\s*$/gm)].map(
            ([, name]) => name,
          );
          return doneNames;
        };

        expect(runArtisan("migrate")).toEqual(migrationNames);
        const document = scopedDocument(readFixture<Diagram>(fixture.diagramPath), fixture.scope);
        const migrated = dumpedSchema(fixture.dialect, database);
        expect(await importedOutline(fixture.dialect, migrated)).toEqual(
          schemaOutline(asLaravelMakesIt(document)),
        );

        expect(runArtisan("migrate:rollback")).toEqual([...migrationNames].reverse());
        const rolledBack = dumpedSchema(fixture.dialect, database);
        expect(await importedOutline(fixture.dialect, rolledBack)).toEqual({
          tables: {},
          enumTypes: {},
        });
      },
      120_000,
    );
  }
});
