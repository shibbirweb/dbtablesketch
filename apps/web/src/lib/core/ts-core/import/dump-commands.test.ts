// IM-08.3: what the commands of the import help write imports without errors. The fixtures are real
// output of each tool (`sql/fixtures/dump-commands/`, see the README there); the expected tables
// and relationships are the lines with `CREATE TABLE` and `FOREIGN KEY` in each file.
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import laravelMysqlDump from "./sql/fixtures/dump-commands/laravel-mysql.sql?raw";
import laravelPostgresqlDump from "./sql/fixtures/dump-commands/laravel-postgresql.sql?raw";
import prismaMysqlScript from "./sql/fixtures/dump-commands/prisma-mysql.sql?raw";
import prismaPostgresqlScript from "./sql/fixtures/dump-commands/prisma-postgresql.sql?raw";
import railsPostgresqlStructure from "./sql/fixtures/dump-commands/rails-postgresql.sql?raw";
import showCreateTableOutput from "./sql/fixtures/dump-commands/show-create-table-mysql.sql?raw";

interface CommandOutput {
  command: string;
  dialect: "mysql" | "postgresql";
  output: string;
  expected: { tables: number; relationships: number };
  /** The tool's own list of migrations: how its statements start and how many there are. */
  migrationRows: { statement: string; count: number } | null;
  /** The other statements the importer lists as skipped: functions and triggers. */
  otherSkipped: number;
}

const commandOutputs: CommandOutput[] = [
  {
    command: "SHOW CREATE TABLE",
    dialect: "mysql",
    output: showCreateTableOutput,
    expected: { tables: 11, relationships: 5 },
    migrationRows: null,
    otherSkipped: 0,
  },
  {
    command: "php artisan schema:dump (MySQL)",
    dialect: "mysql",
    output: laravelMysqlDump,
    expected: { tables: 18, relationships: 13 },
    migrationRows: { statement: "INSERT INTO `migrations`", count: 78 },
    otherSkipped: 0,
  },
  {
    command: "php artisan schema:dump (PostgreSQL)",
    dialect: "postgresql",
    output: laravelPostgresqlDump,
    expected: { tables: 22, relationships: 7 },
    migrationRows: { statement: "COPY public.migrations", count: 1 },
    otherSkipped: 0,
  },
  {
    command: "prisma migrate diff --script (MySQL)",
    dialect: "mysql",
    output: prismaMysqlScript,
    expected: { tables: 6, relationships: 7 },
    migrationRows: null,
    otherSkipped: 0,
  },
  {
    command: "prisma migrate diff --script (PostgreSQL)",
    dialect: "postgresql",
    output: prismaPostgresqlScript,
    expected: { tables: 6, relationships: 7 },
    migrationRows: null,
    otherSkipped: 0,
  },
  {
    command: "bin/rails db:schema:dump (structure.sql)",
    dialect: "postgresql",
    output: railsPostgresqlStructure,
    expected: { tables: 19, relationships: 12 },
    migrationRows: { statement: 'INSERT INTO "schema_migrations"', count: 1 },
    otherSkipped: 10,
  },
];

function lineCount(text: string, pattern: RegExp): number {
  return text.split("\n").filter((line) => pattern.test(line)).length;
}

describe("the output of the import help's commands", () => {
  test.each(commandOutputs)(
    "IM-08.3 $command imports without errors",
    async ({ dialect, output, expected, migrationRows, otherSkipped }) => {
      expect(lineCount(output, /^CREATE TABLE /)).toBe(expected.tables);
      expect(lineCount(output, /FOREIGN KEY/)).toBe(expected.relationships);

      const client = new CoreClient(inProcessTransport(createTypescriptCore()));
      await client.request("new", { name: "Command output", dialect });
      // The dialect is detected, not chosen.
      const parsed = await client.request("import.parse", {
        bytes: new TextEncoder().encode(output).buffer as ArrayBuffer,
      });
      client.close();
      expect(parsed.dialect).toBe(dialect);
      expect(parsed.stats).toMatchObject(expected);
      expect(parsed.warnings).toEqual([]);
      const skippedMigrationRows = parsed.skipped.filter(
        ({ statement }) => migrationRows !== null && statement.startsWith(migrationRows.statement),
      );
      expect(skippedMigrationRows).toHaveLength(migrationRows?.count ?? 0);
      expect(parsed.skipped).toHaveLength(skippedMigrationRows.length + otherSkipped);
    },
  );
});
