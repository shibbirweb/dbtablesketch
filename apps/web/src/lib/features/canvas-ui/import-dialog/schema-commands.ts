// How to get a schema out of each database and tool (IM-08.1): the commands the import dialog's
// help lists, copied exactly as they are here. SQL Server Management Studio has steps instead.
import type { Dialect } from "@dbtablesketch/core-protocol";

export type SchemaCommandId =
  | "mysqldump"
  | "mariadb-dump"
  | "show-create-table"
  | "pg-dump"
  | "sqlserver-generate-scripts"
  | "sqlite-schema"
  | "laravel-schema-dump"
  | "prisma-migrate-diff"
  | "rails-schema-dump";

export type SchemaCommand = {
  id: SchemaCommandId;
  /** The databases whose schema it writes. */
  dialects: readonly Dialect[];
  /** Null when the schema comes from steps in a window, which cannot be copied. */
  command: string | null;
};

const schemaCommands: readonly SchemaCommand[] = [
  { id: "mysqldump", dialects: ["mysql"], command: "mysqldump --no-data <database>" },
  { id: "mariadb-dump", dialects: ["mariadb"], command: "mariadb-dump --no-data <database>" },
  {
    id: "show-create-table",
    dialects: ["mysql", "mariadb"],
    command: "SHOW CREATE TABLE <table>;",
  },
  { id: "pg-dump", dialects: ["postgresql"], command: "pg_dump --schema-only <database>" },
  { id: "sqlserver-generate-scripts", dialects: ["sqlserver"], command: null },
  { id: "sqlite-schema", dialects: ["sqlite"], command: "sqlite3 <file> .schema" },
  {
    id: "laravel-schema-dump",
    dialects: ["mysql", "mariadb", "postgresql", "sqlite"],
    command: "php artisan schema:dump",
  },
  {
    // Prisma 8 has no command that writes the schema as SQL, so the version is named. Prisma 7
    // prints nothing, and ends with code 0, when no prisma.config.ts names a database address: the
    // help says so beside it.
    id: "prisma-migrate-diff",
    dialects: ["mysql", "mariadb", "postgresql"],
    command: "npx prisma@7 migrate diff --from-empty --to-schema prisma/schema.prisma --script",
  },
  {
    id: "rails-schema-dump",
    dialects: ["mysql", "mariadb", "postgresql", "sqlite"],
    command: "bin/rails db:schema:dump",
  },
];

/** Every command, the ones for the open diagram's database first. */
export function schemaCommandsFor(diagramDialect: Dialect): SchemaCommand[] {
  const isForDiagram = (schemaCommand: SchemaCommand) =>
    schemaCommand.dialects.includes(diagramDialect);
  return [
    ...schemaCommands.filter(isForDiagram),
    ...schemaCommands.filter((schemaCommand) => !isForDiagram(schemaCommand)),
  ];
}
