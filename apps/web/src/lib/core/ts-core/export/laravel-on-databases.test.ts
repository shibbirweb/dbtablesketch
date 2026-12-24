// EX-03.5: the golden Laravel migrations run in a Laravel 13 app (apps/web/tests/laravel, see its
// README) on a real database (./database-under-test.ts), make the schema of the diagram they came
// from and roll back. Without a database every test is skipped.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { sqlserverJson } from "./laravel/sqlserver-schema";
import { databaseDialect, databaseName, hasDatabase } from "./database-under-test";
import { scopedDocument } from "./export-scope";
import type { ExportedFile } from "./exporter";
import { asLaravelMakesIt } from "./laravel/as-laravel-makes-it";
import {
  freshDatabase,
  importedDiagram,
  outlineWithoutMigrations,
  readFixture,
  runMigrations,
  testedDialects,
  type TestedDialect,
} from "./laravel/laravel-app-under-test";
import { schemaOutline } from "./laravel/schema-outline";

type MigrationsFixture = {
  /** The golden file's name, `laravel-<name>.json`. */
  name: string;
  dialect: TestedDialect;
  /** The diagram it was exported from. */
  diagramPath: string;
  scope: Scope;
};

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

/** What SQL Server has that the schema's outline does not say. */
function sqlserverObjects(name: string) {
  const namesOf = (query: string) =>
    (sqlserverJson<{ line: string }[]>(name, `${query} FOR JSON PATH`) ?? []).map(
      ({ line }) => line,
    );
  return {
    counters: namesOf(
      "SELECT CONCAT(OBJECT_NAME(object_id), N'.', name, N' ', CONVERT(int, seed_value), N' ', CONVERT(int, increment_value)) AS line FROM sys.identity_columns WHERE OBJECT_NAME(object_id) IN (N'receipts', N'stops', N'visits', N'tickets') ORDER BY line",
    ),
    primaryKeys: namesOf(
      "SELECT i.name AS line FROM sys.key_constraints k JOIN sys.indexes i ON i.object_id = k.parent_object_id AND i.index_id = k.unique_index_id WHERE k.type = N'PK' AND k.is_system_named = 0 AND k.name NOT LIKE N'%[_]primary' ORDER BY line",
    ),
    descendingKeys: namesOf(
      "SELECT i.name AS line FROM sys.indexes i JOIN sys.index_columns c ON c.object_id = i.object_id AND c.index_id = i.index_id WHERE i.is_primary_key = 1 AND c.is_descending_key = 1 ORDER BY line",
    ),
    filteredIndexes: namesOf(
      "SELECT CONCAT(name, N' ', filter_definition) AS line FROM sys.indexes WHERE has_filter = 1 ORDER BY line",
    ),
    schemaComments: namesOf(
      "SELECT CONVERT(nvarchar(max), value) AS line FROM sys.extended_properties WHERE class = 3",
    ),
    untrustedForeignKeys: namesOf(
      "SELECT name AS line FROM sys.foreign_keys WHERE is_disabled = 1 OR is_not_trusted = 1 ORDER BY line",
    ),
  };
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
        const databaseOfFixture = `laravel_${fixture.name.replaceAll("-", "_")}`;
        const database = freshDatabase(databaseOfFixture, fixture.dialect, folder);

        expect(runMigrations("migrate", database, folder)).toEqual(migrationNames);
        const document = scopedDocument(readFixture<Diagram>(fixture.diagramPath), fixture.scope);
        expect(outlineWithoutMigrations(await importedDiagram(database))).toEqual(
          schemaOutline(asLaravelMakesIt(document)),
        );
        if (fixture.name === "hard-cases-sqlserver") {
          expect(sqlserverObjects(database.name)).toEqual({
            counters: [
              "receipts.number 1000 10",
              "stops.id 1 1",
              "tickets.number 1 1",
              "visits.count 1 1",
            ],
            primaryKeys: ["receipts_newest", "shelves_key", "stops_key"],
            descendingKeys: ["receipts_newest"],
            filteredIndexes: [
              "books_translator_id_unique ([translator_id] IS NOT NULL)",
              "copies_place ([room] IS NOT NULL AND [shelf_number] IS NOT NULL)",
            ],
            schemaComments: ["It's for books"],
            untrustedForeignKeys: [],
          });
        }

        const rolledBackNames = runMigrations("migrate:rollback", database, folder);
        expect(rolledBackNames).toEqual([...migrationNames].reverse());
        expect(outlineWithoutMigrations(await importedDiagram(database))).toEqual({
          tables: {},
          enumTypes: {},
        });
      },
      120_000,
    );
  }
});
