// The calls of a Rails `schema.rb` (IM-10.2 to IM-10.6): `create_table` with its key and the calls
// of its block, and the calls that add to a table, an enum or a schema. Each call has one reader,
// found by its name; a call without one is skipped with its whole block and listed in the import
// log (D4). What Rails does with each is in `abstract/schema_definitions.rb` and
// `abstract/schema_statements.rb` of its 8.1 adapters. The Rust core's `rails_tables.rs` gives the
// same for `packages/core-protocol/fixtures/rails-import/`.
import type { Dialect } from "@dbtablesketch/core-protocol";

import type { ParsedImport } from "../importer";
import { flavorOfDialect } from "../sql/sql-importer";
import { SqlSchemaBuilder, type ImportedTable } from "../sql/sql-schema-builder";
import { addRailsColumn, type RailsContext } from "./rails-columns";
import {
  addRailsIndex,
  generatedIndexName,
  readIndex,
  readUniqueConstraint,
} from "./rails-indexes";
import { addRailsForeignKey, readCheckConstraint, readForeignKey, tableNameOf } from "./rails-keys";
import { nameOf, namesOf, RailsOptions, valueIn } from "./rails-options";
import { pluralOf } from "./rails-plurals";
import { railsTypes } from "./rails-types";
import { readRubyCalls, type RubyCall, type RubyPair } from "./ruby-calls";

/** How much of a skipped call's first argument the log shows. */
const longestShownArgument = 60;

/** Reads a call, or gives false when its arguments are not the ones it takes. */
type SchemaReader = (context: RailsContext, call: RubyCall) => boolean;
export type TableReader = (
  context: RailsContext,
  imported: ImportedTable,
  call: RubyCall,
) => boolean;

const booleanPair = (key: string, value: boolean): RubyPair => ({
  key,
  value: { kind: "boolean", value },
});

const pairsOf = (pairs: readonly RubyPair[], keys: readonly string[]): RubyPair[] =>
  pairs.filter((pair) => keys.includes(pair.key));

const pairsWithout = (pairs: readonly RubyPair[], keys: readonly string[]): RubyPair[] =>
  pairs.filter((pair) => !keys.includes(pair.key));

/** `t.string "name", "title"`: a column of the type for every name. */
const columnsOfType =
  (typeName: string): TableReader =>
  (context, imported, { arguments: written, options, line }) => {
    const names = written.map(nameOf);
    if (names.length === 0 || names.includes(null)) {
      return false;
    }
    for (const name of names) {
      addRailsColumn(context, imported, { name: name!, typeName, options, line });
    }
    return true;
  };

/** `t.column "name", :string`. */
const readColumn: TableReader = (context, imported, call) => {
  const name = nameOf(call.arguments[0]);
  const typeName = nameOf(call.arguments[1]);
  if (name === null || typeName === null) {
    return false;
  }
  addRailsColumn(context, imported, { name, typeName, options: call.options, line: call.line });
  return true;
};

/** The key's column; PostgreSQL's `uuid` key gets a default (`postgresql/schema_definitions.rb`). */
function addKeyColumn(
  context: RailsContext,
  imported: ImportedTable,
  key: { name: string; typeName: string; options: readonly RubyPair[]; line: number },
): void {
  const options = [...key.options, booleanPair("primary_key", true)];
  const hasDefault = options.some((pair) => pair.key === "default");
  if (context.dialect === "postgresql" && key.typeName === "uuid" && !hasDefault) {
    options.push({ key: "default", value: { kind: "lambda", text: "gen_random_uuid()" } });
  }
  addRailsColumn(context, imported, { ...key, options });
}

/** `t.primary_key "code", :string`. */
const readPrimaryKey: TableReader = (context, imported, call) => {
  const name = nameOf(call.arguments[0]);
  const typeName = call.arguments.length > 1 ? nameOf(call.arguments[1]) : "primary_key";
  if (name === null || typeName === null) {
    return false;
  }
  addKeyColumn(context, imported, { name, typeName, options: call.options, line: call.line });
  return true;
};

/** `t.timestamps`: both not null unless it says otherwise. */
const readTimestamps: TableReader = (context, imported, { options: written, line }) => {
  const writtenNull = valueIn(written, "null");
  const isNullWritten = writtenNull !== undefined && writtenNull.kind !== "nil";
  const options = isNullWritten ? written : [...written, booleanPair("null", false)];
  for (const name of ["created_at", "updated_at"]) {
    addRailsColumn(context, imported, { name, typeName: "datetime", options, line });
  }
  return true;
};

const referenceOptions = ["polymorphic", "index", "foreign_key", "type"];

/** `t.references "user"` and `t.belongs_to` (`ReferenceDefinition`). */
const readReferences: TableReader = (context, imported, call) => {
  const names = call.arguments.map(nameOf);
  if (names.length === 0 || names.includes(null)) {
    return false;
  }
  for (const name of names) {
    addReference(context, imported, name!, call);
  }
  return true;
};

function addReference(
  context: RailsContext,
  imported: ImportedTable,
  name: string,
  { options: written, line }: RubyCall,
): void {
  const { builder, dialect } = context;
  const tableName = imported.table.name;
  const owner = `Reference ${tableName}.${name}`;
  const options = new RailsOptions(written, owner, line, builder);
  const columnOptions = pairsWithout(written, referenceOptions);
  const polymorphic = options.switchOf("polymorphic");
  const columnNames = [`${name}_id`];
  if (polymorphic) {
    const typeColumn = `${name}_type`;
    columnNames.unshift(typeColumn);
    addRailsColumn(context, imported, {
      name: typeColumn,
      typeName: "string",
      options: [...polymorphic, ...pairsOf(columnOptions, ["null", "first", "after"])],
      line,
    });
    options.warn("it is polymorphic, so it can point to any table and no relationship was made");
  }
  addRailsColumn(context, imported, {
    name: `${name}_id`,
    // SQLite's keys are `integer` (`sqlite3/schema_definitions.rb`).
    typeName: options.nameOf("type") ?? (dialect === "sqlite" ? "integer" : "bigint"),
    options: columnOptions,
    line,
  });
  const index = options.has("index") ? options.switchOf("index") : [];
  if (index) {
    const indexName = polymorphic
      ? `index_${tableName}_on_${name}`
      : generatedIndexName(imported, columnNames);
    addRailsIndex(context, imported, {
      columns: columnNames,
      name: indexName,
      options: index,
      line,
    });
  }
  const foreignKey = options.switchOf("foreign_key");
  if (!foreignKey || polymorphic) {
    return;
  }
  const writtenTable = valueIn(foreignKey, "to_table");
  const toTable = writtenTable ? nameOf(writtenTable) : pluralOf(name);
  if (toTable === null) {
    options.warnNotUnderstood("foreign_key");
    return;
  }
  const fromColumns = [`${name}_id`];
  addRailsForeignKey(context, imported, { fromColumns, toTable, options: foreignKey, line });
}

/** The readers of the calls in a table's block, by name. */
const tableReaders: ReadonlyMap<string, TableReader> = new Map([
  ...[...railsTypes.keys(), "virtual"].map((typeName): [string, TableReader] => [
    typeName,
    columnsOfType(typeName),
  ]),
  ["enum", columnsOfType("enum")],
  ["column", readColumn],
  ["primary_key", readPrimaryKey],
  ["timestamps", readTimestamps],
  ["references", readReferences],
  ["belongs_to", readReferences],
  ["index", readIndex],
  ["foreign_key", readForeignKey],
  ["check_constraint", readCheckConstraint],
  ["unique_constraint", readUniqueConstraint],
]);

/** Options of a table's own call that are for its key (`valid_primary_key_options`). */
const keyOptions = ["limit", "default", "precision", "unsigned", "auto_increment"];
/** Options of a table that a diagram has no place for. */
const tableOptionsWithoutPlace = [
  ...keyOptions,
  "force",
  "if_not_exists",
  "temporary",
  "options",
  "charset",
  "collation",
];

/** `create_table "users", id: :uuid do |t|`. */
const readCreateTable: SchemaReader = (context, call) => {
  const { builder } = context;
  const { line } = call;
  const writtenName = nameOf(call.arguments[0]);
  // A table made `as:` a query has the query's columns, which are not in the file.
  if (writtenName === null || valueIn(call.options, "as")) {
    return false;
  }
  const imported = builder.addTable(tableNameOf(writtenName, context), line);
  const options = new RailsOptions(call.options, `Table ${imported.table.name}`, line, builder);
  imported.table.comment = options.nameOf("comment") ?? "";
  const keyNames = options.namesOf("primary_key") ?? ["id"];
  const id = options.valueOf("id");
  const hasKey = id?.kind !== "nil" && !(id?.kind === "boolean" && !id.value);
  const isKeyList = valueIn(call.options, "primary_key")?.kind === "list";
  if (hasKey && !isKeyList) {
    const idOptions = id?.kind === "pairs" ? id.pairs : [];
    const typeName = nameOf(id?.kind === "pairs" ? valueIn(idOptions, "type") : id);
    if (id && typeName === null && id.kind !== "boolean" && id.kind !== "pairs") {
      options.warnNotUnderstood("id");
    }
    addKeyColumn(context, imported, {
      name: keyNames[0]!,
      typeName: typeName ?? "primary_key",
      options: [...pairsOf(call.options, keyOptions), ...pairsWithout(idOptions, ["type"])],
      line,
    });
  }
  options.warnAboutRest(tableOptionsWithoutPlace);
  for (const inner of call.block?.calls ?? []) {
    const isOnTable = inner.receiver !== null && inner.receiver === call.block!.parameter;
    const reader = isOnTable ? tableReaders.get(inner.name) : undefined;
    if (!reader?.(context, imported, inner)) {
      builder.skip(inner.line, `${callText(inner)} in ${imported.table.name}`);
    }
  }
  if (hasKey && isKeyList) {
    builder.addIndex(
      imported,
      {
        name: null,
        kind: "primary",
        method: null,
        parts: keyNames.map((columnName) => ({ columnName, order: "asc" })),
        comment: "",
      },
      line,
    );
  }
  return true;
};

/** `add_index "users", ["name"]`: the call of a block whose table is its first argument. */
const onTable =
  (what: string, reader: TableReader): SchemaReader =>
  (context, call) => {
    const { builder } = context;
    const [writtenTable, ...rest] = call.arguments;
    const name = nameOf(writtenTable);
    const tableName = name === null ? null : tableNameOf(name, context);
    if (tableName === null || builder.isSkippedView(tableName)) {
      return false;
    }
    const imported = builder.requireTable(tableName, call.line, what);
    return !imported || reader(context, imported, { ...call, arguments: rest });
  };

/** `create_enum "status", ["draft", "sent"]`. */
const readCreateEnum: SchemaReader = (context, call) => {
  const name = nameOf(call.arguments[0]);
  const values = namesOf(call.arguments[1]);
  if (name === null || values === null) {
    return false;
  }
  context.builder.addEnum(tableNameOf(name, context), values);
  return true;
};

const readCreateSchema: SchemaReader = ({ builder }, call) => {
  const name = nameOf(call.arguments[0]);
  if (name !== null) {
    builder.addSchema(name);
  }
  return name !== null;
};

/** A view is skipped and its name kept, so an index on a materialized one is skipped too. */
const readCreateView: SchemaReader = (context, call) => {
  const name = nameOf(call.arguments[0]);
  if (name !== null) {
    context.builder.skipView(tableNameOf(name, context), call.line, callText(call));
  }
  return name !== null;
};

/** The readers of the calls of the schema itself, by name. */
const schemaReaders: ReadonlyMap<string, SchemaReader> = new Map([
  ["create_table", readCreateTable],
  ["create_enum", readCreateEnum],
  ["create_schema", readCreateSchema],
  ["create_view", readCreateView],
  ["add_index", onTable("An index", readIndex)],
  ["add_foreign_key", onTable("A foreign key", readForeignKey)],
  ["add_check_constraint", onTable("A check", readCheckConstraint)],
  ["add_unique_constraint", onTable("A unique constraint", readUniqueConstraint)],
]);

/**
 * A call as the import log shows it: its name and its first argument, such as `t.index ["a"]`. A
 * text of several lines, such as a heredoc of SQL, is left out.
 */
function callText(call: RubyCall): string {
  const first = call.arguments[0];
  const names = namesOf(first);
  const called = call.receiver === null ? call.name : `${call.receiver}.${call.name}`;
  if (!first || !names || names.some((name) => name.includes("\n"))) {
    return called;
  }
  const mark = first.kind === "symbol" ? ":" : "";
  const quote = first.kind === "symbol" ? "" : '"';
  const listed = names.map((name) => `${quote}${name.replace(/[ \t\r]+/g, " ").trim()}${quote}`);
  const text = [...(first.kind === "list" ? `[${listed.join(", ")}]` : `${mark}${listed[0]!}`)];
  const shown =
    text.length > longestShownArgument
      ? `${text.slice(0, longestShownArgument).join("")}...`
      : text.join("");
  return `${called} ${shown}`;
}

/** Whether the call is `ActiveRecord::Schema[8.1].define`, around everything else. */
const isSchema = (call: RubyCall) =>
  call.name === "define" && call.receiver === "ActiveRecord::Schema" && call.block !== null;

/**
 * The calls inside the schema, the enums first, as a column can stand before its enum; fails with
 * `parse_error` where the Ruby cannot be followed.
 */
export function readSchemaCalls(text: string): RubyCall[] {
  const calls = readRubyCalls(text).flatMap((call) =>
    isSchema(call) ? call.block!.calls : [call],
  );
  const isEnum = (call: RubyCall) => call.name === "create_enum";
  return [...calls.filter(isEnum), ...calls.filter((call) => !isEnum(call))];
}

/**
 * Reads the calls one after another into the dialect's types. SQL Server, which IM-10 leaves out,
 * gets PostgreSQL's.
 */
export class RailsSchemaReading {
  private readonly context: RailsContext;

  constructor(diagramDialect: Dialect) {
    const dialect = diagramDialect === "sqlserver" ? "postgresql" : diagramDialect;
    this.context = { builder: new SqlSchemaBuilder(flavorOfDialect[dialect]!), dialect };
  }

  read(call: RubyCall): void {
    const reader = call.receiver === null ? schemaReaders.get(call.name) : undefined;
    if (!reader?.(this.context, call)) {
      this.context.builder.skip(call.line, callText(call));
    }
  }

  finish(): ParsedImport {
    const { builder, dialect } = this.context;
    return {
      format: "rails",
      dialect,
      payload: builder.build(dialect),
      warnings: builder.warnings,
      skipped: builder.skipped,
      outside_foreign_keys: builder.outsideForeignKeys,
    };
  }
}
