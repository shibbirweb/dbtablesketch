// Foreign keys and checks of a Rails `schema.rb` (IM-10.4, IM-10.5), whichever call makes them. They
// go into the builder SQL imports with, so a foreign key to a table outside the file can still link
// to one on the canvas (IM-13).
import type { ReferentialAction } from "@dbtablesketch/core-protocol";

import { withoutOuterParentheses } from "../sql/column-definition";
import type { ImportedTable } from "../sql/sql-schema-builder";
import type { QualifiedName } from "../sql/token-reader";
import type { RailsContext } from "./rails-columns";
import { nameOf, namesOf, RailsOptions, valueIn } from "./rails-options";
import { singularOf } from "./rails-singulars";
import { readSqlText } from "./rails-sql";
import type { TableReader } from "./rails-tables";
import type { RubyPair } from "./ruby-calls";

/** The table's name as Rails has it: in PostgreSQL `auth.users` is a table of the schema `auth`. */
export function tableNameOf(written: string, { dialect }: RailsContext): QualifiedName {
  const dot = dialect === "postgresql" ? written.indexOf(".") : -1;
  return dot > 0
    ? { schema: written.slice(0, dot), name: written.slice(dot + 1) }
    : { schema: null, name: written };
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

/**
 * The columns of a foreign key: the ones of `column:`, or the singular of the table's name without
 * its schema and the key's name (`foreign_key_options`); null when they cannot be read.
 */
function foreignKeyColumns(toTable: string, options: readonly RubyPair[]): string[] | null {
  const column = valueIn(options, "column");
  if (column && column.kind !== "nil") {
    return namesOf(column);
  }
  const primaryKey = valueIn(options, "primary_key");
  const keyNames = primaryKey?.kind === "list" ? namesOf(primaryKey) : ["id"];
  const singular = singularOf(toTable.slice(toTable.lastIndexOf(".") + 1));
  return keyNames && keyNames.map((keyName) => `${singular}_${keyName}`);
}

/** `t.foreign_key "users", column: "author_id"`. */
export const readForeignKey: TableReader = (context, imported, call) => {
  const { options, line } = call;
  const toTable = nameOf(call.arguments[0]);
  const fromColumns = toTable === null ? null : foreignKeyColumns(toTable, options);
  if (toTable === null || fromColumns === null || call.arguments.length !== 1) {
    return false;
  }
  addRailsForeignKey(context, imported, { fromColumns, toTable, options, line });
  return true;
};

/** `t.check_constraint "price > 0", name: "price_check"`; without a name Rails makes a hash. */
export const readCheckConstraint: TableReader = ({ builder }, imported, call) => {
  const written = nameOf(call.arguments[0])?.trim() ?? "";
  if (written === "" || call.arguments.length !== 1) {
    return false;
  }
  const { table } = imported;
  const options = new RailsOptions(call.options, `Check on ${table.name}`, call.line, builder);
  const expression = readSqlText(written, builder.flavor, (reader) =>
    reader.textOf(withoutOuterParentheses(reader.rest())),
  );
  table.checks.push({
    id: builder.makeId(),
    name: options.nameOf("name"),
    expression: expression ?? written,
  });
  options.warnAboutRest(["validate", "if_exists", "if_not_exists"]);
  return true;
};
