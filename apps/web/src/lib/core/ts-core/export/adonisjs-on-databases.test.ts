// EX-05.5: the golden AdonisJS migrations run in an app of each version (apps/web/tests/adonisjs, see
// its README) on a real database (./database-under-test.ts), make the schema of the diagram they came
// from and roll back. Without a database every test is skipped.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import {
  adonisFramework,
  adonisMigrationTables,
  adonisVersions,
  makeAdonisApp,
  runAdonisMigrations,
} from "./adonisjs/adonisjs-app-under-test";
import { databaseDialect, databaseName, hasDatabase } from "./database-under-test";
import { scopedDocument } from "./export-scope";
import type { ExportedFile } from "./exporter";
import { asLaravelMakesIt } from "./laravel/as-laravel-makes-it";
import {
  freshDatabase,
  importedDiagram,
  outlineWithoutMigrations,
  readFixture,
  testedDialects,
  type TestedDialect,
} from "./laravel/laravel-app-under-test";
import { schemaOutline } from "./laravel/schema-outline";
import { sqlserverObjects } from "./laravel/sqlserver-schema";

type MigrationsFixture = {
  /** The golden file's name, `adonisjs-<name>.json`. */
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

describe("AdonisJS migrations on real databases", () => {
  let temporaryFolder = "";

  beforeAll(() => {
    temporaryFolder = mkdtempSync(join(tmpdir(), "adonisjs-on-databases-"));
  });

  afterAll(() => {
    rmSync(temporaryFolder, { recursive: true, force: true });
  });

  // Without a database every fixture is listed and skipped, so the file always has tests.
  const cases = migrationsFixtures
    .filter(({ dialect }) => !hasDatabase || dialect === databaseDialect)
    .flatMap((fixture) => adonisVersions.map((version) => ({ ...fixture, version })));
  for (const { name, dialect, diagramPath, scope, version } of cases) {
    test.skipIf(!hasDatabase)(
      `EX-05.5 the AdonisJS ${version} migrations of ${name} run and roll back on ${databaseName}`,
      async () => {
        const folder = join(temporaryFolder, `${version}-${name}`);
        // The files of both versions are the same but for the version at the top (D4).
        const files = readFixture<ExportedFile[]>(`export-files/adonisjs-${name}.json`);
        makeAdonisApp(version, folder, files);
        const databaseOfFixture = `adonisjs_${version}_${name.replaceAll("-", "_")}`;
        const database = freshDatabase(databaseOfFixture, dialect, folder);

        expect(runAdonisMigrations("migration:run", database, folder)).toBe(files.length);
        const document = scopedDocument(readFixture<Diagram>(diagramPath), scope);
        const migrated = await importedDiagram(database);
        expect(outlineWithoutMigrations(migrated, adonisMigrationTables)).toEqual(
          schemaOutline(asLaravelMakesIt(document, adonisFramework)),
        );
        if (name === "hard-cases-sqlserver") {
          expect(sqlserverObjects(database.name, "pkey")).toEqual({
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

        expect(runAdonisMigrations("migration:rollback", database, folder)).toBe(files.length);
        expect(
          outlineWithoutMigrations(await importedDiagram(database), adonisMigrationTables),
        ).toEqual({ tables: {}, enumTypes: {} });
      },
      120_000,
    );
  }
});
