// Indexes and foreign keys of a Rails `schema.rb` (IM-10.4), whichever call makes them. They go into
// the builder SQL imports with, so a foreign key to a table outside the file can still link to one
// on the canvas (IM-13).
import type { ReferentialAction } from "@dbtablesketch/core-protocol";

import type { ImportedTable } from "../sql/sql-schema-builder";
import type { QualifiedName } from "../sql/token-reader";
import type { RailsContext } from "./rails-columns";
import { RailsOptions } from "./rails-options";
import type { RubyPair } from "./ruby-calls";

/** The longest index name Rails writes, in bytes; a longer one gets a hash (`max_index_name_size`). */
const longestIndexName = 62;

/** The table's name as Rails has it: in PostgreSQL `auth.users` is a table of the schema `auth`. */
export function tableNameOf(written: string, { dialect }: RailsContext): QualifiedName {
  const dot = dialect === "postgresql" ? written.indexOf(".") : -1;
  return dot > 0
    ? { schema: written.slice(0, dot), name: written.slice(dot + 1) }
    : { schema: null, name: written };
}

/** The name Rails gives an index without one; null when it would be a hash (`generate_index_name`). */
function generatedIndexName(tableName: string, columnNames: readonly string[]): string | null {
  const name = `index_${tableName}_on_${columnNames.join("_and_")}`;
  return new TextEncoder().encode(name).length <= longestIndexName ? name : null;
}

export type WrittenRailsIndex = {
  columnNames: readonly string[];
  /** The name without a `name:`; null for the one Rails makes of the columns. */
  name: string | null;
  options: readonly RubyPair[];
  line: number;
};

export function addRailsIndex(
  { builder }: RailsContext,
  imported: ImportedTable,
  { columnNames, name, options: pairs, line }: WrittenRailsIndex,
): void {
  const tableName = imported.table.name;
  const options = new RailsOptions(pairs, `Index on ${tableName}`, line, builder);
  const isUnique = options.booleanOf("unique") === true;
  builder.addIndex(
    imported,
    {
      name: options.nameOf("name") ?? name ?? generatedIndexName(tableName, columnNames),
      kind: isUnique ? "unique" : "index",
      method: options.nameOf("using")?.toLowerCase() ?? null,
      parts: columnNames.map((columnName) => ({ columnName, order: "asc" })),
      comment: options.nameOf("comment") ?? "",
    },
    line,
  );
  options.warnAboutRest(["if_exists", "if_not_exists", "algorithm"]);
}

/** The actions Rails has (`action_sql` in `abstract/schema_creation.rb`). */
const referentialActions: Record<string, ReferentialAction> = {
  nullify: "set_null",
  cascade: "cascade",
  restrict: "restrict",
};

function actionOf(options: RailsOptions, key: string): ReferentialAction | null {
  const written = options.nameOf(key);
  if (written === null) {
    return null;
  }
  const action = Object.hasOwn(referentialActions, written) ? referentialActions[written]! : null;
  if (action === null) {
    options.warnNotUnderstood(key);
  }
  return action;
}

export type WrittenRailsForeignKey = {
  fromColumns: string[];
  toTable: string;
  options: readonly RubyPair[];
  line: number;
};

/** Keeps the foreign key until every table is read. */
export function addRailsForeignKey(
  context: RailsContext,
  imported: ImportedTable,
  { fromColumns, toTable, options: pairs, line }: WrittenRailsForeignKey,
): void {
  const owner = `Foreign key on ${imported.table.name}`;
  const options = new RailsOptions(pairs, owner, line, context.builder);
  imported.foreignKeys.push({
    line,
    name: options.nameOf("name"),
    fromColumns,
    toTable: tableNameOf(toTable, context),
    toColumns: options.namesOf("primary_key"),
    onDelete: actionOf(options, "on_delete"),
    onUpdate: actionOf(options, "on_update"),
  });
  options.warnAboutRest([
    "to_table",
    "column",
    "deferrable",
    "validate",
    "if_exists",
    "if_not_exists",
  ]);
}
