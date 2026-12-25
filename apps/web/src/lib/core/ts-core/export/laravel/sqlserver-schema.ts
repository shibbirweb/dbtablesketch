// The schema of a SQL Server database as a diagram (EX-03.5): the server has no tool that writes it
// as SQL, so its own catalog is asked, through the container's `sqlcmd`. For tests.
import type {
  Check,
  Column,
  ColumnType,
  Diagram,
  Index,
  ReferentialAction,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";
import { expect } from "vitest";

import { clientCommand, runInContainer } from "../database-under-test";
import { checkOf, columnOf, indexOf, relationshipOf, tableOf, typeOf } from "../sqlite-hard-cases";

type CatalogColumn = {
  id: number;
  name: string;
  typeName: string;
  byteLength: number;
  precision: number;
  scale: number;
  isNullable: boolean;
  isIdentity: boolean;
  definition?: string;
  comment?: string;
};

type CatalogTable = {
  id: number;
  schemaName: string;
  name: string;
  comment?: string;
  columns: CatalogColumn[];
  indexes?: {
    id: number;
    name: string;
    isUnique: boolean;
    isPrimaryKey: boolean;
    typeName: string;
    comment?: string;
    parts: { columnId: number; isDescending: boolean }[];
  }[];
  checks?: { id: number; name: string; isSystemNamed: boolean; definition: string }[];
  foreignKeys?: {
    id: number;
    name: string;
    toTableId: number;
    onDelete: string;
    onUpdate: string;
    parts: { fromColumnId: number; toColumnId: number }[];
  }[];
};

/** The comment of an object: of a table (class 1, no part), its column or its index (class 7). */
const commentOf = (objectClass: number, partId: string) =>
  `(SELECT CONVERT(nvarchar(max), p.value) FROM sys.extended_properties p WHERE p.class = ${objectClass} AND p.major_id = t.object_id AND p.minor_id = ${partId} AND p.name = N'MS_Description') AS comment`;

const catalogQuery = `SELECT t.object_id AS id, SCHEMA_NAME(t.schema_id) AS schemaName, t.name, ${commentOf(1, "0")},
  JSON_QUERY((SELECT c.column_id AS id, c.name, TYPE_NAME(c.user_type_id) AS typeName, c.max_length AS byteLength,
      c.precision, c.scale, c.is_nullable AS isNullable, c.is_identity AS isIdentity, d.definition, ${commentOf(1, "c.column_id")}
    FROM sys.columns c LEFT JOIN sys.default_constraints d ON d.object_id = c.default_object_id
    WHERE c.object_id = t.object_id ORDER BY c.column_id FOR JSON PATH)) AS columns,
  JSON_QUERY((SELECT i.index_id AS id, i.name, i.is_unique AS isUnique, i.is_primary_key AS isPrimaryKey,
      i.type_desc AS typeName, ${commentOf(7, "i.index_id")},
      JSON_QUERY((SELECT ic.column_id AS columnId, ic.is_descending_key AS isDescending FROM sys.index_columns ic
        WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id ORDER BY ic.key_ordinal, ic.index_column_id FOR JSON PATH)) AS parts
    FROM sys.indexes i WHERE i.object_id = t.object_id AND i.index_id > 0 ORDER BY i.index_id FOR JSON PATH)) AS indexes,
  JSON_QUERY((SELECT k.object_id AS id, k.name, k.is_system_named AS isSystemNamed, k.definition
    FROM sys.check_constraints k WHERE k.parent_object_id = t.object_id ORDER BY k.object_id FOR JSON PATH)) AS checks,
  JSON_QUERY((SELECT f.object_id AS id, f.name, f.referenced_object_id AS toTableId,
      f.delete_referential_action_desc AS onDelete, f.update_referential_action_desc AS onUpdate,
      JSON_QUERY((SELECT fc.parent_column_id AS fromColumnId, fc.referenced_column_id AS toColumnId
        FROM sys.foreign_key_columns fc WHERE fc.constraint_object_id = f.object_id
        ORDER BY fc.constraint_column_id FOR JSON PATH)) AS parts
    FROM sys.foreign_keys f WHERE f.parent_object_id = t.object_id ORDER BY f.object_id FOR JSON PATH)) AS foreignKeys
FROM sys.tables t WHERE t.is_ms_shipped = 0 ORDER BY t.object_id FOR JSON PATH`;

/** What a query with `FOR JSON` gives, null for no rows. */
export function sqlserverJson<Rows>(databaseName: string, query: string): Rows | null {
  const run = runInContainer(
    clientCommand("sqlserver", "-y 0"),
    `USE [${databaseName}];\nGO\nSET NOCOUNT ON;\nSELECT CONCAT(CONVERT(nvarchar(max), N'found: '), (${query}));\nGO\n`,
  );
  expect(run.exitCode, run.output).toBe(0);
  const [, json = ""] = run.output.split("found: ");
  // The client may break a long line; JSON has no line breaks of its own.
  const text = json.replace(/[\r\n]/g, "").trim();
  return text === "" ? null : (JSON.parse(text) as Rows);
}

/**
 * An expression without the brackets around names and the `N` before texts, as a diagram's own are
 * written.
 */
export function withoutSqlserverQuotes(expression: string): string {
  return expression.replace(/N?('(?:[^']|'')*')|\[((?:[^\]]|\]\])*)\]/g, (_, text, name) =>
    typeof text === "string" ? text : String(name).replaceAll("]]", "]"),
  );
}

function typeOfColumn({ typeName, byteLength, precision, scale }: CatalogColumn): ColumnType {
  switch (typeName) {
    case "nvarchar":
    case "nchar":
      return typeOf(typeName, [byteLength === -1 ? "max" : byteLength / 2]);
    case "varchar":
    case "char":
    case "varbinary":
    case "binary":
      return typeOf(typeName, [byteLength === -1 ? "max" : byteLength]);
    case "decimal":
    case "numeric":
      return typeOf(typeName, [precision, scale]);
    case "time":
    case "datetime2":
    case "datetimeoffset":
      return typeOf(typeName, [scale]);
    default:
      return typeOf(typeName);
  }
}

const actionOf = (words: string) => words.toLowerCase() as ReferentialAction;

/** The tables of the database, without what it keeps for itself. */
export function sqlserverDiagram(databaseName: string): Diagram {
  const found = sqlserverJson<CatalogTable[]>(databaseName, catalogQuery) ?? [];
  const schemaNames = [...new Set(found.map(({ schemaName }) => schemaName))].filter(
    (schemaName) => schemaName !== "dbo",
  );
  const columnId = (tableId: number, id: number) => `${tableId}.${id}`;
  const tables = found.map((table): Table => {
    const indexes = table.indexes ?? [];
    const keyColumns = indexes.find(({ isPrimaryKey }) => isPrimaryKey)?.parts ?? [];
    return tableOf(table.name, {
      id: String(table.id),
      schema_id: table.schemaName === "dbo" ? null : table.schemaName,
      comment: table.comment ?? "",
      columns: table.columns.map((column): Column =>
        columnOf(columnId(table.id, column.id), typeOfColumn(column), {
          name: column.name,
          nullable: column.isNullable,
          primary_key: keyColumns.length === 1 && keyColumns[0]!.columnId === column.id,
          auto_increment: column.isIdentity,
          default:
            column.definition === undefined
              ? null
              : { kind: "expression", value: withoutSqlserverQuotes(column.definition) },
          comment: column.comment ?? "",
        }),
      ),
      indexes: indexes.map((index): Index =>
        indexOf(`${table.id}-${index.id}`, {
          name: index.name,
          kind: index.isPrimaryKey ? "primary" : index.isUnique ? "unique" : "index",
          method: index.typeName === "SPATIAL" ? "spatial" : null,
          parts: index.parts.map((part) => ({
            column_id: columnId(table.id, part.columnId),
            order: part.isDescending ? ("desc" as const) : ("asc" as const),
          })),
          comment: index.comment ?? "",
        }),
      ),
      checks: (table.checks ?? []).map(({ id, name, isSystemNamed, definition }): Check =>
        checkOf(String(id), isSystemNamed ? null : name, withoutSqlserverQuotes(definition)),
      ),
    });
  });
  const relationships = found.flatMap((table) =>
    (table.foreignKeys ?? []).map((key): Relationship => ({
      ...relationshipOf(
        String(key.id),
        key.parts.map((part) => columnId(table.id, part.fromColumnId)),
        key.parts.map((part) => columnId(key.toTableId, part.toColumnId)),
        {
          name: key.name,
          on_delete: actionOf(key.onDelete),
          on_update: actionOf(key.onUpdate),
        },
      ),
    })),
  );
  const diagram = blogDiagram();
  return {
    ...diagram,
    name: "Migrated",
    dialect: "sqlserver",
    schema: {
      ...diagram.schema,
      schemas: schemaNames.map((name) => ({ id: name, name, comment: "" })),
      enums: [],
      groups: [],
      notes: [],
      tables,
      relationships,
    },
    layout: { ...diagram.layout, groups: {}, notes: {}, relationships: {}, tables: {} },
  };
}

/**
 * What SQL Server has that the schema's outline does not say; `impliedKeySuffix` is what the
 * framework's own names of primary keys end in, which are left out.
 */
export function sqlserverObjects(name: string, impliedKeySuffix: string) {
  const namesOf = (query: string) =>
    (sqlserverJson<{ line: string }[]>(name, `${query} FOR JSON PATH`) ?? []).map(
      ({ line }) => line,
    );
  return {
    counters: namesOf(
      "SELECT CONCAT(OBJECT_NAME(object_id), N'.', name, N' ', CONVERT(int, seed_value), N' ', CONVERT(int, increment_value)) AS line FROM sys.identity_columns WHERE OBJECT_NAME(object_id) IN (N'receipts', N'stops', N'visits', N'tickets') ORDER BY line",
    ),
    primaryKeys: namesOf(
      `SELECT i.name AS line FROM sys.key_constraints k JOIN sys.indexes i ON i.object_id = k.parent_object_id AND i.index_id = k.unique_index_id WHERE k.type = N'PK' AND k.is_system_named = 0 AND k.name NOT LIKE N'%[_]${impliedKeySuffix}' ORDER BY line`,
    ),
    descendingKeys: namesOf(
      "SELECT i.name AS line FROM sys.indexes i JOIN sys.index_columns c ON c.object_id = i.object_id AND c.index_id = i.index_id WHERE i.is_primary_key = 1 AND c.is_descending_key = 1 ORDER BY line",
    ),
    filteredIndexes: namesOf(
      "SELECT CONCAT(name, N' ', filter_definition) AS line FROM sys.indexes WHERE has_filter = 1 ORDER BY line",
    ),
    schemaComments: namesOf(
      "SELECT CONVERT(nvarchar(max), value) AS line FROM sys.extended_properties WHERE class = 3",
    ),
    untrustedForeignKeys: namesOf(
      "SELECT name AS line FROM sys.foreign_keys WHERE is_disabled = 1 OR is_not_trusted = 1 ORDER BY line",
    ),
  };
}
