// IM-08.1: the text of every command in the import help, each checked on 2026-12-24 in the
// documentation of the tool it belongs to, whose address is beside it.
import { expect, test } from "vitest";

import { editorMessages } from "#lib/i18n/editor-messages.ts";

import { schemaCommandsFor } from "./schema-commands";

const documentedCommands = [
  {
    id: "mysqldump",
    dialects: ["mysql"],
    command: "mysqldump --no-data <database>",
    documentation: "https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html",
  },
  {
    id: "mariadb-dump",
    dialects: ["mariadb"],
    command: "mariadb-dump --no-data <database>",
    documentation:
      "https://mariadb.com/docs/server/clients-and-utilities/backup-restore-and-import-clients/mariadb-dump",
  },
  {
    id: "show-create-table",
    dialects: ["mysql", "mariadb"],
    command: "SHOW CREATE TABLE <table>;",
    documentation: "https://dev.mysql.com/doc/refman/8.4/en/show-create-table.html",
  },
  {
    id: "pg-dump",
    dialects: ["postgresql"],
    command: "pg_dump --schema-only <database>",
    documentation: "https://www.postgresql.org/docs/current/app-pgdump.html",
  },
  {
    id: "sqlserver-generate-scripts",
    dialects: ["sqlserver"],
    command: null,
    documentation:
      "https://learn.microsoft.com/en-us/ssms/scripting/generate-and-publish-scripts-wizard",
  },
  {
    id: "sqlite-schema",
    dialects: ["sqlite"],
    command: "sqlite3 <file> .schema",
    documentation: "https://www.sqlite.org/cli.html",
  },
  {
    id: "laravel-schema-dump",
    dialects: ["mysql", "mariadb", "postgresql", "sqlite"],
    command: "php artisan schema:dump",
    documentation: "https://laravel.com/docs/13.x/migrations#squashing-migrations",
  },
  {
    // Prisma 7 renamed --to-schema-datamodel to --to-schema, and Prisma 8 has no `migrate diff`
    // (its CLI reference, 2026-12-25).
    id: "prisma-migrate-diff",
    dialects: ["mysql", "mariadb", "postgresql"],
    command: "npx prisma@7 migrate diff --from-empty --to-schema prisma/schema.prisma --script",
    documentation: "https://www.prisma.io/docs/cli/v7/migrate/diff",
  },
  {
    id: "rails-schema-dump",
    dialects: ["mysql", "mariadb", "postgresql", "sqlite"],
    command: "bin/rails db:schema:dump",
    documentation:
      "https://guides.rubyonrails.org/active_record_migrations.html#schema-dumping-and-you",
  },
];

test("IM-08.1 the help has one command per source, with its exact text and its databases", () => {
  const listed = schemaCommandsFor("mysql").toSorted((first, second) =>
    first.id.localeCompare(second.id),
  );
  const documented = documentedCommands
    .map(({ id, dialects, command }) => ({ id, dialects, command }))
    .toSorted((first, second) => first.id.localeCompare(second.id));
  expect(listed).toEqual(documented);
});

test("IM-08.1 the help says what Prisma 7 needs before its command prints anything", () => {
  // Run on 2026-12-26 with Prisma 7.10.1: without datasource.url in prisma.config.ts the command
  // ends with code 0 and prints nothing; with an address no server answers it prints the SQL.
  const { detail } = editorMessages.importDialog.schemaHelp.sources["prisma-migrate-diff"];
  expect(detail).toContain("datasource.url set in prisma.config.ts");
});

test("IM-08.1 the commands for the open diagram's database come first", () => {
  const identifiers = (dialect: Parameters<typeof schemaCommandsFor>[0]) =>
    schemaCommandsFor(dialect).map((schemaCommand) => schemaCommand.id);
  expect(identifiers("postgresql").slice(0, 4)).toEqual([
    "pg-dump",
    "laravel-schema-dump",
    "prisma-migrate-diff",
    "rails-schema-dump",
  ]);
  expect(identifiers("sqlserver")[0]).toBe("sqlserver-generate-scripts");
  expect(identifiers("sqlite")[0]).toBe("sqlite-schema");
  expect(identifiers("mariadb")[0]).toBe("mariadb-dump");
});
