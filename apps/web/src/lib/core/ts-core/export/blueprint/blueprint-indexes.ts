// The entries under `indexes:` of a Laravel Blueprint draft (EX-04.4): a word with the names of the
// columns. Laravel names each index itself, so one it would name like another, or that the database
// would refuse without what a draft cannot say, is left out and named in the omissions.
import type { Column, Index } from "@dbtablesketch/core-protocol";

import { dialectDisplayNames } from "../dialect-display-names";
import type { LaravelDialect } from "../laravel/laravel-column-types";
import { impliedName, orderedKeyColumnIds } from "../laravel/laravel-keys";
import type { SqlWriter } from "../sql/write-sql";
import { shown } from "./blueprint-columns";
import { definitionOf, entryOf, type DraftTable } from "./draft-table";

/** The words of types MySQL makes no index of without a length. */
const wordsWithoutIndex = /^(text|mediumText|longText|json|binary|geometry)( |$)/;

/** The words of types SQL Server makes no index of. */
const wordsNeverIndexed = /^(text|binary|geometry|geography)( |$)/;

/** What a unique key of columns that may be empty does in SQL Server, where Laravel makes it. */
const emptyValuesText =
  "takes empty values as equal, since Laravel leaves none out of a unique key";

/** The methods whose indexes a btree can stand for. */
const replacedMethods: readonly (string | null)[] = [null, "btree", "hash", "brin"];

/** Whether an entry can name the columns, which Blueprint reads with commas between them. */
const areNamesKept = (columnNames: readonly string[]): boolean =>
  columnNames.every((name) => !name.includes(",") && name === name.trim());

/** An index as a comment names it. */
export function indexText(table: DraftTable["table"], { kind, name, parts }: Index): string {
  const partTexts = parts.map((part) =>
    "expression" in part
      ? part.expression
      : (table.columns.find(({ id }) => id === part.column_id)?.name ?? part.column_id),
  );
  const word = { index: "index", unique: "unique index", primary: "primary key" }[kind];
  return shown(`The ${word}${name ? ` ${name}` : ""} (${partTexts.join(", ")})`);
}

/** Adds the indexes of each model; `takenNames` holds the names Laravel gave the indexes before. */
export function addIndexes(
  draft: DraftTable,
  laravel: LaravelDialect,
  writer: SqlWriter,
  takenNames: Set<string>,
): void {
  const { table, model, omissions } = draft;
  const { sql, hasUnsigned: isMysqlFamily, namesPrimaryKeys: isSqlserver } = laravel;
  const databaseName = dialectDisplayNames[laravel.dialect];
  const nameOf = (columnNames: readonly string[], word: string) =>
    impliedName(model.tableName, columnNames, word.toLowerCase());
  // PostgreSQL cuts a long name, and SQLite takes any.
  const isTooLong = (name: string) =>
    (isMysqlFamily || isSqlserver) && name.length > sql.maximumNameLength;
  const tooLong = `the name Laravel gives it is too long for ${databaseName}`;

  const addUnique = (column: Column) => {
    const columnName = draft.columnNames.get(column.id) ?? column.name;
    const entry = entryOf(draft, columnName);
    const name = nameOf([columnName], "unique");
    if (entry?.definition && entry.definition.endsWith(" unique") && isTooLong(name)) {
      entry.definition = entry.definition.slice(0, -" unique".length);
      omissions.push(`${shown(column.name)} is not unique, since ${tooLong}`);
    } else {
      takenNames.add(name);
      if (writer.isUniqueWithNulls(table, column)) {
        omissions.push(`${shown(column.name)} ${emptyValuesText}`);
      }
    }
  };
  const primaryKey = orderedKeyColumnIds(table, sql);
  table.columns
    .filter(({ id, unique }) => unique && !(primaryKey.length === 1 && primaryKey[0] === id))
    .forEach(addUnique);

  const keyNames = primaryKey.map((columnId) => draft.columnNames.get(columnId) ?? columnId);
  // Only SQL Server gets the name Laravel gives the key.
  const isKeyTooLong = isSqlserver && isTooLong(nameOf(keyNames, "primary"));
  if (primaryKey.length > 1) {
    if (!areNamesKept(keyNames)) {
      omissions.push("The primary key is left out, since a draft cannot name its columns");
    } else if (isKeyTooLong) {
      omissions.push(`The primary key is left out, since ${tooLong}`);
    } else {
      draft.indexes.push({ word: "primary", columnNames: keyNames });
    }
  } else if (isKeyTooLong) {
    const entry = entryOf(draft, keyNames[0]!);
    if (entry?.definition && entry.definition.endsWith(" primary")) {
      entry.definition = entry.definition.slice(0, -" primary".length);
      omissions.push(`The primary key is left out, since ${tooLong}`);
    }
  }
  const sayLost = (text: string, words: readonly string[]) => {
    const lost = words.filter((word) => word !== "");
    if (lost.length > 0) {
      omissions.push(`${text} loses its ${lost.join(", ")}, since a draft cannot say that`);
    }
  };
  for (const index of table.indexes) {
    const text = indexText(table, index);
    if (index.kind === "primary") {
      const isDescending = index.parts.some(({ order }) => order === "desc");
      sayLost(text, [
        index.name && sql.namesPrimaryKeys ? "name" : "",
        isDescending && sql.ordersPrimaryKeys ? "order" : "",
        index.comment && sql.describe ? "comment" : "",
      ]);
      continue;
    }
    if (writer.isLeftOut(table, index)) {
      omissions.push(shown(writer.leftOutIndexText(table, index)));
      continue;
    }
    const columnNames = index.parts.flatMap((part) =>
      "column_id" in part ? [draft.columnNames.get(part.column_id) ?? part.column_id] : [],
    );
    const { method, algorithm } = laravel.indexMethod(index.method?.toLowerCase() ?? "");
    const word = method === "index" ? index.kind : method;
    const name = nameOf(columnNames, word);
    const withoutIndex = columnNames.find((columnName) => {
      const definition = definitionOf(draft, columnName);
      if (isSqlserver) {
        return wordsNeverIndexed.test(definition);
      }
      return isMysqlFamily ? wordsWithoutIndex.test(definition) : /^json( |$)/.test(definition);
    });
    let reason: string | null = null;
    if (columnNames.length < index.parts.length) {
      reason = "a draft has no indexes of expressions";
    } else if (!areNamesKept(columnNames)) {
      reason = "a draft cannot name its columns";
    } else if (!replacedMethods.includes(algorithm)) {
      reason = `a draft makes no ${algorithm} indexes`;
    } else if (method === "sql") {
      reason = "a draft makes no spatial indexes";
    } else if (method === "index" && isSqlserver && withoutIndex !== undefined) {
      reason = `${databaseName} makes no index of ${withoutIndex}`;
    } else if (method === "index" && withoutIndex !== undefined && !sql.foreignKeysInTable) {
      reason = isMysqlFamily
        ? `${databaseName} needs a length for ${withoutIndex}`
        : `${databaseName} makes no such index of json`;
    } else if (isTooLong(name)) {
      reason = tooLong;
    } else if (takenNames.has(name)) {
      reason = "the draft has one of the same columns";
    }
    if (reason !== null) {
      omissions.push(`${text} is left out, since ${shown(reason)}`);
      continue;
    }
    takenNames.add(name);
    draft.indexes.push({ word, columnNames });
    if (writer.isUniqueKeyWithNulls(table, index)) {
      omissions.push(`${text} ${emptyValuesText}`);
    }
    sayLost(text, [
      index.name ? "name" : "",
      index.parts.some(({ order }) => order === "desc") ? "order" : "",
      sql.writesIndexPrefixLength &&
      index.parts.some((part) => "column_id" in part && part.length !== undefined)
        ? "length"
        : "",
      algorithm === "hash" || algorithm === "brin" ? "method" : "",
      index.comment ? "comment" : "",
    ]);
  }
}
