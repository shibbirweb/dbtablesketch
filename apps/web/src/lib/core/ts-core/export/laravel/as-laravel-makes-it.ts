// The diagram whose schema the Laravel migrations of another one make (EX-03.5): every difference
// the export makes on purpose or the database makes by itself, and no other. Anything else a test
// finds is a fault of the exporter. For tests.
import type {
  Check,
  Column,
  ColumnType,
  Diagram,
  Enum,
  Index,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { primaryKeyColumnIds } from "../primary-key";
import { documentWithoutRefused } from "../refused-by-database";
import { SqlWriter } from "../sql/write-sql";
import { catalogTypeName, laravelDialectFor } from "./laravel-column-types";
import { isForeignKey, keyNames } from "./laravel-keys";

/** PostgreSQL's types whose digits of a second Laravel always writes (D9). */
const postgresqlMoments = new Set(["time", "timetz", "timestamp", "timestamptz"]);

function hasNoParams(type: ColumnType): type is ColumnType & { name: string } {
  return "name" in type && type.array_dims === 0 && type.params.length === 0;
}

export function asLaravelMakesIt(diagram: Diagram): Diagram {
  const laravel = laravelDialectFor(diagram.dialect)!;
  const { sql } = laravel;
  const isMysqlFamily = laravel.hasUnsigned;
  const isMariadb = diagram.dialect === "mariadb";
  // MySQL's refused actions and enums without values, which the files' comments name (D25, D26).
  const document = documentWithoutRefused(diagram, sql);
  const writer = new SqlWriter(document, sql);
  // The names of the keys that have none, and on SQLite of the indexes whose name is taken.
  const names = keyNames(document, writer);

  // An enum with its values on the column is a type of its own in PostgreSQL (CO-09.2).
  const inlineEnums: Enum[] = [];

  const madeType = (table: Table, column: Column): ColumnType => {
    const { type } = column;
    if (sql.hasEnumTypes && "name" in type && type.name === "enum" && type.values) {
      const values = type.values.map((name) => ({ name, comment: "" }));
      const id = `${column.id}-type`;
      const name = `${table.name}_${column.name}`;
      inlineEnums.push({ id, schema_id: table.schema_id, name, values, comment: "" });
      return { enum_id: id, array_dims: type.array_dims };
    }
    if (!hasNoParams(type)) {
      return type;
    }
    const typeName = catalogTypeName(laravel, type.name);
    if (diagram.dialect === "postgresql" && postgresqlMoments.has(typeName)) {
      return { ...type, params: [6] };
    }
    return isMariadb && typeName === "json" ? { ...type, name: "longtext" } : type;
  };

  /** MariaDB's `json` is a `longtext` with this check. */
  const jsonChecks = ({ id, name, type }: Column): Check[] =>
    isMariadb && "name" in type && type.name.toLowerCase() === "json"
      ? [{ id: `${id}-json`, name: null, expression: `json_valid(${name})` }]
      : [];

  const madeColumn = (table: Table, column: Column): Column => {
    const primaryKey = primaryKeyColumnIds(table);
    const isWholeKey = primaryKey.length === 1 && primaryKey[0] === column.id;
    // SQLite keeps an enum's values with a check, as its SQL export does.
    const valuesChecks: Check[] = sql.valuesBecomeChecks
      ? writer.valuesChecks(column).map((clause) => ({
          id: `${column.id}-values`,
          name: null,
          expression: clause.replace(/^CHECK /, ""),
        }))
      : [];
    return {
      ...column,
      type: madeType(table, column),
      // SQLite counts only a column that is the whole key.
      auto_increment: column.auto_increment && (isWholeKey || !laravel.countsOnlyAsKey),
      comment: sql.commentLines ? "" : column.comment,
      checks: [...column.checks, ...valuesChecks, ...jsonChecks(column)],
    };
  };

  const madeIndex = (table: Table, index: Index): Index => ({
    ...index,
    name: index.kind === "primary" ? index.name : (names.indexes.get(index) ?? index.name),
    // InnoDB makes a B-tree of a hash index, and MySQL's dump says so.
    method:
      diagram.dialect === "mysql" && index.method?.toLowerCase() === "hash" ? null : index.method,
    parts: index.parts.map((part) => {
      if ("expression" in part || sql.writesIndexPrefixLength) {
        return part;
      }
      return { column_id: part.column_id, order: part.order };
    }),
    // Only MySQL's SQL keeps an index's comment.
    comment: sql.commentsInline ? index.comment : "",
  });

  /** The indexes MySQL makes for the foreign keys that have none, with the foreign key's name. */
  const foreignKeyIndexes = (table: Table): Index[] => {
    if (!isMysqlFamily) {
      return [];
    }
    const primaryKey = table.columns.filter((column) => column.primary_key).map(({ id }) => id);
    const uniqueColumns = table.columns.filter((column) => column.unique).map(({ id }) => [id]);
    const indexed = table.indexes.map((index) =>
      index.parts.map((part) => ("column_id" in part ? part.column_id : "")),
    );
    const allIndexed = [primaryKey, ...uniqueColumns, ...indexed];
    return document.schema.relationships
      .filter(
        (relationship) => isForeignKey(relationship) && relationship.from.table_id === table.id,
      )
      .filter(
        ({ from }) =>
          !allIndexed.some((columnIds) =>
            from.column_ids.every((columnId, position) => columnIds[position] === columnId),
          ),
      )
      .map((relationship) => ({
        id: `${relationship.id}-index`,
        name: names.foreignKeys.get(relationship)?.name ?? null,
        kind: "index",
        method: null,
        parts: relationship.from.column_ids.map((columnId) => ({
          column_id: columnId,
          order: "asc" as const,
        })),
        comment: "",
      }));
  };

  const madeTable = (table: Table): Table => ({
    ...table,
    comment: sql.commentLines ? "" : table.comment,
    columns: table.columns.map((column) => madeColumn(table, column)),
    indexes: [
      // MariaDB has no indexes on expressions, which the file says.
      ...table.indexes
        .filter((index) => !writer.isLeftOut(table, index))
        .map((index) => madeIndex(table, index)),
      ...foreignKeyIndexes(table),
    ],
  });

  /** MariaDB's dump leaves `RESTRICT` out, which is what a foreign key without an action does. */
  const madeAction = (action: Relationship["on_delete"]) =>
    isMariadb && action === "restrict" ? null : action;

  const madeRelationship = (relationship: Relationship): Relationship => ({
    ...relationship,
    // SQLite keeps no names of foreign keys that Laravel could write.
    name: sql.foreignKeysInTable ? null : (names.foreignKeys.get(relationship)?.name ?? null),
    on_delete: madeAction(relationship.on_delete),
    on_update: madeAction(relationship.on_update),
  });

  const tables = document.schema.tables
    // The databases that take no table without columns get none (D20).
    .filter(({ columns }) => columns.length > 0 || laravel.takesTablesWithoutColumns)
    .map(madeTable);

  return {
    ...document,
    schema: {
      ...document.schema,
      enums: [...document.schema.enums, ...inlineEnums],
      tables,
      relationships: document.schema.relationships.filter(isForeignKey).map(madeRelationship),
    },
  };
}
