// EX-04.5: Blueprint builds the golden drafts in the Laravel 13 app of EX-03.5, and the migrations
// it writes run on a real database (./database-under-test.ts) and make the tables and columns of the
// diagram, but for what the draft's own comments name. Without a database every test is skipped.
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Diagram, Scope } from "@dbtablesketch/core-protocol";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { asBlueprintMakesIt, schemasToMake, withoutNames } from "./blueprint/as-blueprint-makes-it";
import {
  clientCommand,
  databaseDialect,
  databaseName,
  hasDatabase,
  isSqlite,
  runInContainer,
  runProgram,
} from "./database-under-test";
import { scopedDocument } from "./export-scope";
import {
  expectSuccess,
  freshDatabase,
  importedDiagram,
  outlineWithoutMigrations,
  readFixture,
  runArtisan,
  runMigrations,
  testedDialects,
  type TestedDialect,
} from "./laravel/laravel-app-under-test";
import { schemaOutline } from "./laravel/schema-outline";

type DraftFixture = {
  /** The golden file's name, `blueprint-<name>.json`. */
  name: string;
  dialect: TestedDialect;
  /** The diagram it was exported from. */
  diagramPath: string;
  scope: Scope;
};

const draftFixtures: DraftFixture[] = [
  ...testedDialects.flatMap((dialect): DraftFixture[] => [
    {
      name: `online-shop-${dialect}`,
      dialect,
      diagramPath: `online-shop/${dialect}.dbts.json`,
      scope: "all",
    },
    {
      name: `laravel-hard-cases-${dialect}`,
      dialect,
      diagramPath: `export-files/diagrams/laravel-hard-cases-${dialect}.dbts.json`,
      scope: "all",
    },
  ]),
  {
    name: "hard-cases-sqlserver",
    dialect: "sqlserver",
    diagramPath: "export-files/diagrams/blueprint-hard-cases-sqlserver.dbts.json",
    scope: "all",
  },
  {
    name: "hard-cases-postgresql",
    dialect: "postgresql",
    diagramPath: "export-files/diagrams/blueprint-hard-cases-postgresql.dbts.json",
    scope: "all",
  },
  {
    name: "two-tables-postgresql",
    dialect: "postgresql",
    diagramPath: "online-shop/postgresql.dbts.json",
    scope: { ids: ["orders", "order_items"] },
  },
];

describe("Laravel Blueprint drafts on real databases", () => {
  let temporaryFolder = "";

  beforeAll(() => {
    temporaryFolder = mkdtempSync(join(tmpdir(), "blueprint-on-databases-"));
  });

  afterAll(() => {
    rmSync(temporaryFolder, { recursive: true, force: true });
  });

  // Without a database every fixture is listed and skipped, so the file always has tests.
  const fixtures = draftFixtures.filter(
    ({ dialect }) => !hasDatabase || dialect === databaseDialect,
  );
  for (const { name, dialect, diagramPath, scope } of fixtures) {
    test.skipIf(!hasDatabase)(
      `EX-04.5 Blueprint builds the draft of ${name} and it migrates on ${databaseName}`,
      async () => {
        const { filename, content } = readFixture<{ filename: string; content: string }>(
          `export-files/blueprint-${name}.json`,
        );
        // Blueprint writes to the folder it is started in, so each draft has a clean one, with the
        // folder every Laravel app has for its migrations.
        const folder = join(temporaryFolder, name);
        mkdirSync(join(folder, "database/migrations"), { recursive: true });
        writeFileSync(join(folder, filename), content);
        const database = freshDatabase(`blueprint_${name.replaceAll("-", "_")}`, dialect, folder);
        runArtisan(["blueprint:build", "--only=migrations,models"], database, folder);
        const expected = asBlueprintMakesIt(
          scopedDocument(readFixture<Diagram>(diagramPath), scope),
          content,
        );
        const modelsFolder = join(folder, "app/Models");
        const modelFiles = readdirSync(modelsFolder);
        expect(modelFiles).toHaveLength(expected.schema.tables.length);
        for (const modelFile of modelFiles) {
          expectSuccess(runProgram("php", ["-l", join(modelsFolder, modelFile)]));
        }

        for (const schemaName of schemasToMake(content)) {
          expectSuccess(
            dialect === "sqlserver"
              ? runInContainer(
                  clientCommand(dialect),
                  `USE ${database.name};\nGO\nCREATE SCHEMA [${schemaName}];\nGO\n`,
                )
              : runInContainer(
                  [...clientCommand(dialect), `--dbname=${database.name}`],
                  `CREATE SCHEMA "${schemaName}";\n`,
                ),
          );
        }
        expect(runMigrations("migrate", database, folder)).toHaveLength(
          expected.schema.tables.length,
        );
        const migrated = await importedDiagram(database);
        expect(outlineWithoutMigrations(withoutNames(migrated))).toEqual(schemaOutline(expected));

        if (!isSqlite) {
          expectSuccess(
            runInContainer(clientCommand(dialect), `DROP DATABASE ${database.name};\n`),
          );
        }
      },
      120_000,
    );
  }
});
