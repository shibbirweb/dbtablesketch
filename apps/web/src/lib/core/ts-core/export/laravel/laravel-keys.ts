// The indexes and foreign keys of the Laravel migrations (EX-03.3): their names, the Blueprint calls
// that make them, and SQL for what Blueprint cannot write.
import type { Column, Diagram, Id, Index, Relationship, Table } from "@dbtablesketch/core-protocol";

import { shortenedName } from "../../index-names";
import { orderedPrimaryIndex, primaryKeyColumnIds } from "../primary-key";
import type { SqlDialect } from "../sql/sql-dialect";
import { type SqlWriter, writtenActionWords } from "../sql/write-sql";
import type { LaravelDialect } from "./laravel-column-types";
import { databaseStatement, freeName, hasPlaceholder } from "./migration-file";
import { phpCommentLines, phpText, phpValue } from "./php-text";

/** The name of a unique column or a foreign key; an implied one is what Laravel makes itself. */
export type KeyName = { name: string; isImplied: boolean };

export type KeyNames = {
  indexes: Map<Index, string>;
  /** The names of the columns' own unique keys. */
  uniqueColumns: Map<Column, KeyName>;
  /** The names of the primary keys, for the databases where Laravel writes them. */
  primaryKeys: Map<Table, KeyName>;
  /** Left out where the database keeps no names of foreign keys and it has none (SQLite). */
  foreignKeys: Map<Relationship, KeyName>;
};

/** What every statement is written from. */
export type MigrationContext = {
  document: Diagram;
  laravel: LaravelDialect;
  writer: SqlWriter;
  names: KeyNames;
};

/** The table as Laravel's methods take it, with its schema. */
export function tableReference(table: Table, writer: SqlWriter): string {
  const schemaName = writer.schemaName(table.schema_id);
  return schemaName ? `${schemaName}.${table.name}` : table.name;
}

/** Whether Laravel reads the name of a table or schema as more than one name. */
function isSplitTableName(name: string): boolean {
  return name === "*" || name.includes(".") || / as /i.test(name);
}

/** Whether Laravel reads the name of a column, index or foreign key as more than one name. */
export function isSplitName(name: string): boolean {
  return isSplitTableName(name) || name.includes("->");
}

export function isSplitTable(table: Table, writer: SqlWriter): boolean {
  return isSplitTableName(table.name) || isSplitTableName(writer.schemaName(table.schema_id) ?? "");
}

export function columnNamesOf(table: Table, columnIds: readonly Id[]): string[] {
  return columnIds.map(
    (columnId) => table.columns.find((column) => column.id === columnId)?.name ?? columnId,
  );
}

/** One name as a text, several as a list. */
export function phpNames(names: readonly string[]): string {
  return names.length === 1 ? phpText(names[0]!) : phpValue(names);
}

/** The name Laravel gives a key without one. */
export function impliedName(
  tableName: string,
  columnNames: readonly string[],
  suffix: string,
): string {
  return [tableName, ...columnNames, suffix]
    .join("_")
    .replace(/[A-Z]/g, (letter) => letter.toLowerCase())
    .replace(/[-.]/g, "_");
}

/** The primary key's columns in the order the database keeps. */
export function orderedKeyColumnIds(table: Table, sql: SqlDialect): Id[] {
  const parts = orderedPrimaryIndex(table, sql)?.parts;
  return parts
    ? parts.flatMap((part) => ("column_id" in part ? [part.column_id] : []))
    : primaryKeyColumnIds(table);
}

/** How a framework names the key of a table's columns that has none. */
export type ImpliedKeyName = (
  table: Table,
  writer: SqlWriter,
  columnNames: readonly string[],
  suffix: string,
) => string;

const impliedLaravelName: ImpliedKeyName = (table, writer, columnNames, suffix) =>
  impliedName(tableReference(table, writer), columnNames, suffix);

export function isForeignKey(relationship: Relationship): boolean {
  return relationship.kind !== "many_to_many";
}

/**
 * The names of all keys: the ones they have, those of the SQL export for indexes without one, and
 * the framework's own for the rest, cut to the database's limit and numbered when another key has them.
 */
export function keyNames(
  document: Diagram,
  writer: SqlWriter,
  impliedNameOf: ImpliedKeyName = impliedLaravelName,
): KeyNames {
  const { sql } = writer;
  const { tables, relationships } = document.schema;
  const names: KeyNames = {
    indexes: new Map(),
    uniqueColumns: new Map(),
    primaryKeys: new Map(),
    foreignKeys: new Map(),
  };
  const impliedKeyName = (
    table: Table,
    columnNames: readonly string[],
    suffix: string,
    takenNames: Set<string>,
  ): KeyName => {
    const implied = impliedNameOf(table, writer, columnNames, suffix);
    const name = freeName(shortenedName(implied, sql.maximumNameLength), takenNames);
    return { name, isImplied: name === implied };
  };

  const takenIndexNames = new Set(tables.map((table) => table.name.toLowerCase()));
  const indexes = tables.flatMap((table) =>
    table.indexes.filter((index) => index.kind !== "primary").map((index) => ({ table, index })),
  );
  for (const { table, index } of indexes) {
    if (!writer.isUniqueKeyInTable(index)) {
      const name = writer.indexName(table, index);
      takenIndexNames.add(name.toLowerCase());
      names.indexes.set(index, name);
    }
  }
  // Laravel makes these an index of their own, whose name is global like the others.
  for (const { table, index } of indexes) {
    if (writer.isUniqueKeyInTable(index)) {
      names.indexes.set(index, freeName(writer.indexName(table, index), takenIndexNames));
    }
  }
  for (const table of tables) {
    for (const column of table.columns) {
      if (column.unique && !column.primary_key) {
        names.uniqueColumns.set(
          column,
          impliedKeyName(table, [column.name], "unique", takenIndexNames),
        );
      }
    }
  }

  const ownKeyNames = new Map(
    tables.map((table) => [table, table.indexes.find(({ kind }) => kind === "primary")?.name]),
  );
  const takenPrimaryNames = new Set(
    [...ownKeyNames.values()].flatMap((name) => (name ? [name.toLowerCase()] : [])),
  );
  for (const table of tables) {
    const ownName = ownKeyNames.get(table);
    const columnNames = columnNamesOf(table, orderedKeyColumnIds(table, sql));
    names.primaryKeys.set(
      table,
      ownName
        ? { name: ownName, isImplied: false }
        : impliedKeyName(table, columnNames, "primary", takenPrimaryNames),
    );
  }

  const foreignKeys = relationships.filter(isForeignKey);
  const takenKeyNames = new Set(
    foreignKeys.flatMap(({ name }) => (name ? [name.toLowerCase()] : [])),
  );
  for (const relationship of foreignKeys) {
    const from = writer.tables.get(relationship.from.table_id);
    if (relationship.name) {
      names.foreignKeys.set(relationship, { name: relationship.name, isImplied: false });
    } else if (from && !sql.foreignKeysInTable) {
      const columnNames = columnNamesOf(from, relationship.from.column_ids);
      names.foreignKeys.set(
        relationship,
        impliedKeyName(from, columnNames, "foreign", takenKeyNames),
      );
    }
  }
  return names;
}

/** The names of an index's columns, or null when a part says more than its column. */
function plainColumnNames(table: Table, index: Index, writer: SqlWriter): string[] | null {
  const columnIds = index.parts.map((part) =>
    "column_id" in part &&
    part.order !== "desc" &&
    (part.length === undefined || !writer.sql.writesIndexPrefixLength)
      ? part.column_id
      : null,
  );
  return columnIds.includes(null)
    ? null
    : columnNamesOf(
        table,
        columnIds.filter((columnId) => columnId !== null),
      );
}

/** Lines inside the table's closure, and statements that follow it. */
export type KeyStatements = { inTable: string[]; after: string[] };

export function indexStatements(
  table: Table,
  index: Index,
  { laravel, writer, names }: MigrationContext,
): KeyStatements {
  if (writer.isLeftOut(table, index)) {
    return { inTable: phpCommentLines(writer.leftOutIndexText(table, index)), after: [] };
  }
  const { sql } = laravel;
  const name = names.indexes.get(index) ?? writer.indexName(table, index);
  const comments = sql.commentLines && index.comment ? phpCommentLines(index.comment) : [];
  const { method, algorithm } = laravel.indexMethod(index.method?.toLowerCase() ?? "");
  const isUnique = index.kind === "unique" && method === "index";
  // Blueprint has no comment for an index, which MySQL keeps for all but the special ones.
  const losesComment = index.comment !== "" && sql.commentsInline && method === "index";
  const isInSql = method === "sql" || writer.isUniqueKeyWithNulls(table, index);
  if (!losesComment && !isInSql && !isSplitName(name)) {
    const columnNames = plainColumnNames(table, index, writer);
    if (columnNames !== null) {
      const callArguments = [phpNames(columnNames), phpText(name)];
      if (algorithm !== null) {
        callArguments.push(phpText(algorithm));
      }
      const call = `$table->${isUnique ? "unique" : method}(${callArguments.join(", ")});`;
      return { inTable: [...comments, call], after: [] };
    }
    const parts = writer.indexParts(table, index);
    if (!isUnique && method === "index" && algorithm === null && !hasPlaceholder(parts)) {
      const call = `$table->rawIndex(${phpText(parts)}, ${phpText(name)});`;
      return { inTable: [...comments, call], after: [] };
    }
  }
  const statement = databaseStatement(writer.addIndexStatement(table, index, name));
  return { inTable: [], after: [...comments, statement] };
}

/** `->onDelete('cascade')->onUpdate('set null')`, each when the foreign key has it. */
function actionCalls({ on_delete, on_update }: Relationship, sql: SqlDialect): string {
  const call = (method: string, action: Relationship["on_delete"]) =>
    action ? `->${method}(${phpText(writtenActionWords(action, sql).toLowerCase())})` : "";
  return `${call("onDelete", on_delete)}${call("onUpdate", on_update)}`;
}

/** Whether Laravel reads every name of the foreign key as one name. */
export function isForeignKeyWritable(
  relationship: Relationship,
  to: Table,
  { writer, names }: MigrationContext,
): boolean {
  return (
    !isSplitTable(to, writer) &&
    !columnNamesOf(to, relationship.to.column_ids).some(isSplitName) &&
    !isSplitName(names.foreignKeys.get(relationship)?.name ?? "")
  );
}

/** The arguments that give a foreign key its name, none when Laravel makes the same one. */
function nameArguments(relationship: Relationship, { names }: MigrationContext): string[] {
  const keyName = names.foreignKeys.get(relationship);
  return keyName && !keyName.isImplied ? [phpText(keyName.name)] : [];
}

/** `$table->foreign('user_id')->references('id')->on('users');`. */
export function foreignKeyCall(
  relationship: Relationship,
  from: Table,
  to: Table,
  context: MigrationContext,
): string {
  const fromColumns = phpNames(columnNamesOf(from, relationship.from.column_ids));
  const toColumns = phpNames(columnNamesOf(to, relationship.to.column_ids));
  const foreignArguments = [fromColumns, ...nameArguments(relationship, context)].join(", ");
  const target = phpText(tableReference(to, context.writer));
  return `$table->foreign(${foreignArguments})->references(${toColumns})->on(${target})${actionCalls(relationship, context.laravel.sql)};`;
}

/** What makes a `foreignId()` column a foreign key to the `id` of a table. */
export function constrainedCalls(
  relationship: Relationship,
  to: Table,
  context: MigrationContext,
): string {
  const [name] = nameArguments(relationship, context);
  const target = phpText(tableReference(to, context.writer));
  const constrainedArguments = name === undefined ? target : `${target}, 'id', ${name}`;
  return `->constrained(${constrainedArguments})${actionCalls(relationship, context.laravel.sql)}`;
}

/** The foreign key as SQL, with its name. */
export function foreignKeySql(
  relationship: Relationship,
  from: Table,
  { writer, names }: MigrationContext,
): string {
  const name = names.foreignKeys.get(relationship)?.name ?? null;
  const clause = writer.foreignKeyClause({ ...relationship, name });
  return databaseStatement(`ALTER TABLE ${writer.tableName(from)} ADD ${clause}`);
}
