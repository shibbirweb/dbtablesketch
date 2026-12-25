// The AdonisJS apps of apps/web/tests/adonisjs (see its README) with the migrations of an export, on
// an empty database of their own (../database-under-test.ts) (EX-05.5). For tests.
import { copyFileSync, cpSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expect } from "vitest";

import { databaseName, runProgram } from "../database-under-test";
import type { ExportedFile } from "../exporter";
import type { MigrationFramework } from "../laravel/as-laravel-makes-it";
import { expectSuccess, type FreshDatabase } from "../laravel/laravel-app-under-test";

/** The versions the export offers, which are the folders with the packages of each. */
export const adonisVersions = ["v7", "v6"] as const;
export type AdonisVersion = (typeof adonisVersions)[number];

/** AdonisJS's own tables of the migrations that ran. */
export const adonisMigrationTables = ["adonis_schema", "adonis_schema_versions"];

/** What Knex makes of the exported files otherwise than Laravel. */
export const adonisFramework: MigrationFramework = {
  // The table without its schema; only its name loses its dots and dashes.
  impliedKeyName: (table, _writer, columnNames, suffix) =>
    [table.name.replace(/[-.]/g, "_"), ...columnNames, suffix].join("_").toLowerCase(),
  writesMomentDigits: false,
  namesSqliteForeignKeys: true,
};

const appsFolder = fileURLToPath(new URL("../../../../../../tests/adonisjs/", import.meta.url));

/** Makes the app in an empty folder and puts the exported files in it, as a user does. */
export function makeAdonisApp(
  version: AdonisVersion,
  folder: string,
  files: readonly ExportedFile[],
): void {
  cpSync(join(appsFolder, "app"), folder, { recursive: true });
  copyFileSync(join(appsFolder, version, "package.json"), join(folder, "package.json"));
  symlinkSync(join(appsFolder, version, "node_modules"), join(folder, "node_modules"));
  for (const { path, text } of files) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
}

/** Runs the app's migrations, or rolls all of them back; gives the number of the ones that ran. */
export function runAdonisMigrations(
  command: "migration:run" | "migration:rollback",
  { dialect, environment }: FreshDatabase,
  folder: string,
): number {
  const commandArguments = [
    command,
    ...(command === "migration:rollback" ? ["--batch=0"] : []),
    // In production, where version 7 writes no model classes of the tables afterwards.
    "--force",
    "--compact-output",
  ];
  const output = expectSuccess(
    runProgram("node", ["ace", ...commandArguments], {
      folder,
      environment: { ...environment, DB_DIALECT: dialect, NODE_ENV: "production", NO_COLOR: "1" },
    }),
  );
  // The job's log shows what ran.
  console.log(`${databaseName}: node ace ${commandArguments.join(" ")}\n${output}`);
  const [, count] = /(?:Executed|Reverted) (\d+) migrations/.exec(output) ?? [];
  expect(count, output).toBeDefined();
  return Number(count);
}
