// The diagram whose schema the Laravel migrations of another one make (EX-03.5), or those of another
// framework (EX-05.5): every difference the export makes on purpose or the database makes by itself,
// and no other. Anything else a test finds is a fault of the exporter. For tests.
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
import { type ImpliedKeyName, isForeignKey, keyNames } from "./laravel-keys";
import { withoutSqlserverQuotes } from "./sqlserver-schema";

/** What the migrations of another framework make otherwise than Laravel's. */
export type MigrationFramework = {
  impliedKeyName?: ImpliedKeyName;
  /** Laravel always writes the digits of a second for PostgreSQL (D9). */
  writesMomentDigits: boolean;
  /** Laravel cannot give a foreign key its name on SQLite. */
  namesSqliteForeignKeys: boolean;
};

const laravelFramework: MigrationFramework = {
  writesMomentDigits: true,
  namesSqliteForeignKeys: false,
};

/** PostgreSQL's types with digits of a second. */
const postgresqlMoments = new Set(["time", "timetz", "timestamp", "timestamptz"]);

/** SQL Server's types whose digits of a second are 7 when none are given. */
const sqlserverMoments = new Set(["time", "datetime2", "datetimeoffset"]);

/** A check as SQL Server keeps it: a list of values as `OR`s, the last value first. */
function sqlserverCheck(check: Check): Check {
  const expression = withoutSqlserverQuotes(check.expression);
  const [, columnName = "", list = ""] = /^\(?(\w+) IN \(('.*')\)\)?$/i.exec(expression) ?? [];
  const values = list.match(/'(?:[^']|'')*'/g) ?? [];
  return {
    ...check,
    expression:
      values.length === 0
        ? expression
        : values
            .reverse()
            .map((value) => `${columnName} = ${value}`)
            .join(" OR "),
  };
}

function hasNoParams(type: ColumnType): type is ColumnType & { name: string } {
  return "name" in type && type.array_dims === 0 && type.params.length === 0;
}

export function asLaravelMakesIt(
  diagram: Diagram,
  framework: MigrationFramework = laravelFramework,
): Diagram {
  const laravel = laravelDialectFor(diagram.dialect)!;
  const { sql } = laravel;
  const isMysqlFamily = laravel.hasUnsigned;
  const isMariadb = diagram.dialect === "mariadb";
  const isSqlserver = diagram.dialect === "sqlserver";
  // MySQL's refused actions and enums without values, which the files' comments name (D25, D26).
  const document = documentWithoutRefused(diagram, sql);
  const writer = new SqlWriter(document, sql);
  // The names of the keys that have none, and on SQLite of the indexes whose name is taken.
  const names = keyNames(document, writer, framework.impliedKeyName);

  // An enum with its values on the column is a type of its own in PostgreSQL (CO-09.2).
  const inlineEnums: Enum[] = [];

  const madeType = (table: Table, column: Column): ColumnType => {
    const { type } = column;
    if (isSqlserver) {
      const { name, params } = laravel.keptType(column, {
        namedEnum: undefined,
        enumTypeName: undefined,
      })!;
      if (name.endsWith("(max)")) {
        return { name: name.replace("(max)", ""), params: ["max"], array_dims: 0 };
      }
      const digits = params.length === 0 && sqlserverMoments.has(name) ? [7] : params;
      return { name, params: [...digits], array_dims: 0 };
    }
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
    if (
      framework.writesMomentDigits &&
      diagram.dialect === "postgresql" &&
      postgresqlMoments.has(typeName)
    ) {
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
    const checks = [...column.checks, ...valuesChecks, ...jsonChecks(column)];
    const isNow =
      isSqlserver &&
      column.default?.kind === "expression" &&
      /^current_timestamp$/i.test(column.default.value);
    return {
      ...column,
      // SQL Server's other name for it.
      default: isNow ? { kind: "expression", value: "getdate()" } : column.default,
      type: madeType(table, column),
      // SQLite counts only a column that is the whole key.
      auto_increment: column.auto_increment && (isWholeKey || !laravel.countsOnlyAsKey),
      comment: sql.commentLines ? "" : column.comment,
      checks: isSqlserver ? checks.map(sqlserverCheck) : checks,
    };
  };

  const madeIndex = (table: Table, index: Index): Index => ({
    ...index,
    name: index.kind === "primary" ? index.name : (names.indexes.get(index) ?? index.name),
    // InnoDB makes a B-tree of a hash index, and MySQL's dump says so.
    method:
      isSqlserver && index.method === "btree"
        ? null
        : diagram.dialect === "mysql" && index.method?.toLowerCase() === "hash"
          ? null
          : index.method,
    parts: index.parts.map((part) => {
      if ("expression" in part || sql.writesIndexPrefixLength) {
        return part;
      }
      return { column_id: part.column_id, order: part.order };
    }),
    // Only MySQL's and SQL Server's SQL keep an index's comment.
    comment: sql.commentsInline || sql.describe ? index.comment : "",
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
    checks: isSqlserver ? table.checks.map(sqlserverCheck) : table.checks,
    columns: table.columns.map((column) => madeColumn(table, column)),
    indexes: [
      // MariaDB has no indexes on expressions, which the file says.
      ...table.indexes
        .filter((index) => !writer.isLeftOut(table, index))
        .map((index) => madeIndex(table, index)),
      ...foreignKeyIndexes(table),
    ],
  });

  /** MariaDB's dump leaves `RESTRICT` out, which is what a foreign key without an action does; in SQL
   * Server it is `NO ACTION`. */
  const madeAction = (action: Relationship["on_delete"]) =>
    (isMariadb || !sql.hasRestrict) && action === "restrict" ? null : action;

  const madeRelationship = (relationship: Relationship): Relationship => ({
    ...relationship,
    name:
      sql.foreignKeysInTable && !framework.namesSqliteForeignKeys
        ? null
        : (names.foreignKeys.get(relationship)?.name ?? null),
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
