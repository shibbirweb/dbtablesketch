// EX-03.5: the golden Laravel migrations run in a Laravel 13 app (apps/web/tests/laravel, see its
// README) on a real database (./database-under-test.ts), make the schema of the diagram they came
// from and roll back. Without a database every test is skipped.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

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
