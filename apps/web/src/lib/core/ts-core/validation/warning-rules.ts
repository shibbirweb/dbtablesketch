// Warnings: valid, but probably a mistake (06-data-model.md, Validation). `unknown_type` reads
// the type catalog (CO-03.3); attributes a dialect does not support join later.
import type {
  Column,
  ColumnType,
  Diagram,
  Dialect,
  Issue,
  Table,
} from "@dbtablesketch/core-protocol";

import { columnTypeText } from "../column-type-text";
import { dialectDisplayNames } from "../export/dialect-display-names";
import { unknownColumnNames } from "../operations/check-expressions";
import { hasSchemas, shownTableName } from "../schema-names";
import { findCatalogType, isKnownType, takesAnyTypeName } from "../type-catalog";
import { sqliteAffinity } from "../type-catalog/sqlite-affinity";
import { checkLabel, checksOf, nameKey, type ValidationRule } from "./validation-rule";

/** The longest identifier each dialect accepts; SQLite has no limit. */
const identifierLimits: Record<Dialect, number | null> = {
  mysql: 64,
  mariadb: 64,
  postgresql: 63,
  sqlserver: 128,
  sqlite: null,
};

function tableWithoutPrimaryKey(document: Diagram): Issue[] {
  return document.schema.tables
    .filter(
      (table) =>
        !table.columns.some((column) => column.primary_key) &&
        !table.indexes.some((index) => index.kind === "primary"),
    )
    .map((table) => ({
      code: "table_without_primary_key",
      message: `${shownTableName(document, table)} has no primary key`,
      object_ids: [table.id],
    }));
}

type ResolvedEnd = { table: Table; columns: Column[] };

function resolveEnds(document: Diagram) {
  const tables = new Map(document.schema.tables.map((table) => [table.id, table]));
  const resolve = (end: { table_id: string; column_ids: string[] }): ResolvedEnd | null => {
    const table = tables.get(end.table_id);
    const columns = end.column_ids.map((columnId) =>
      table?.columns.find((column) => column.id === columnId),
    );
    return table && columns.every(Boolean) ? { table, columns: columns as Column[] } : null;
  };
  return document.schema.relationships.flatMap((relationship) => {
    const from = resolve(relationship.from);
    const to = resolve(relationship.to);
    return from && to ? [{ relationship, from, to }] : [];
  });
}

/**
 * The type a column means, for comparing a foreign key with its target: the catalog's name for a
 * name or an alias (`int` is PostgreSQL's `integer`), the name itself for a custom type, the
 * affinity in a dialect that takes any type name (SQLite), a named enum by its id, each with its
 * array dimensions.
 */
function canonicalTypeName(dialect: Dialect, column: Column): string {
  const type = column.type;
  const name = "enum_id" in type ? `enum:${type.enum_id}` : comparedTypeName(dialect, type.name);
  return `${name}${"[]".repeat(type.array_dims)}`;
}

function comparedTypeName(dialect: Dialect, typeName: string): string {
  if (takesAnyTypeName(dialect)) {
    return sqliteAffinity(typeName);
  }
  return findCatalogType(dialect, typeName)?.name ?? nameKey(typeName);
}

function foreignKeyTypeMismatch(document: Diagram): Issue[] {
  return resolveEnds(document).flatMap(({ relationship, from, to }) =>
    from.columns.flatMap((column, position) => {
      const target = to.columns[position];
      if (
        !target ||
        canonicalTypeName(document.dialect, column) === canonicalTypeName(document.dialect, target)
      ) {
        return [];
      }
      return [
        {
          code: "foreign_key_type_mismatch",
          message: `${shownTableName(document, from.table)}.${column.name} and ${shownTableName(document, to.table)}.${target.name} have different types`,
          object_ids: [relationship.id, from.table.id, column.id, target.id],
        },
      ];
    }),
  );
}

function isUniqueKey(table: Table, columns: Column[]): boolean {
  if (columns.length === 1 && (columns[0]!.primary_key || columns[0]!.unique)) {
    return true;
  }
  const wanted = new Set(columns.map((column) => column.id));
  return table.indexes.some(
    (index) =>
      index.kind !== "index" &&
      index.parts.length === wanted.size &&
      index.parts.every((part) => "column_id" in part && wanted.has(part.column_id)),
  );
}

function targetNotUnique(document: Diagram): Issue[] {
  return resolveEnds(document)
    .filter(
      ({ relationship, to }) =>
        relationship.kind !== "many_to_many" && !isUniqueKey(to.table, to.columns),
    )
    .map(({ relationship, to }) => ({
      code: "relationship_target_not_unique",
      message: `Relationship ${relationship.name ?? relationship.id} points to columns of ${shownTableName(document, to.table)} that are not a primary key or unique`,
      object_ids: [relationship.id, to.table.id, ...to.columns.map((column) => column.id)],
    }));
}

function optionalMismatch(document: Diagram): Issue[] {
  return resolveEnds(document).flatMap(({ relationship, from }) => {
    const nullable = from.columns.some((column) => column.nullable);
    if (relationship.kind === "many_to_many" || nullable === relationship.from_optional) {
      return [];
    }
    return [
      {
        code: "optional_mismatch",
        message: relationship.from_optional
          ? `Relationship ${relationship.name ?? relationship.id} is optional, but its foreign key in ${shownTableName(document, from.table)} is not nullable`
          : `Relationship ${relationship.name ?? relationship.id} is required, but its foreign key in ${shownTableName(document, from.table)} is nullable`,
        // No table yet: the online shop's products would get a badge the design preview does not
        // draw, which changes its selected header (CV-19.4).
        object_ids: [relationship.id, ...from.columns.map((column) => column.id)],
      },
    ];
  });
}

function indexNameTooLong(document: Diagram): Issue[] {
  const limit = identifierLimits[document.dialect];
  if (limit === null) {
    return [];
  }
  return document.schema.tables.flatMap((table) =>
    table.indexes
      .filter((index) => index.name !== null && index.name.length > limit)
      .map((index) => ({
        code: "index_name_too_long",
        message: `Index ${index.name} in table ${shownTableName(document, table)} is longer than ${limit} characters`,
        object_ids: [table.id, index.id],
      })),
  );
}

/** Named enum columns are always known, so the unknown type rule never looks up an enum's name. */
const noEnumNames: ReadonlyMap<string, string> = new Map();

/**
 * A column type the dialect's catalog does not know is kept as a custom type and flagged, worded
 * as the design preview's custom type issue.
 */
function unknownType(document: Diagram): Issue[] {
  return document.schema.tables.flatMap((table) =>
    table.columns
      .filter((column) => !isKnownType(document.dialect, column.type))
      .map((column) => ({
        code: "unknown_type",
        message: `${shownTableName(document, table)}.${column.name} uses ${columnTypeText(column.type, noEnumNames)}, which is not a ${dialectDisplayNames[document.dialect]} type; it is kept as a custom type`,
        object_ids: [table.id, column.id],
      })),
  );
}

/**
 * The values a column chooses from, or undefined for a column that takes none: a named enum's
 * values, or the column's own (MySQL `enum` and `set`, which the catalog marks as taking values).
 */
function columnEnumValues(document: Diagram, type: ColumnType): string[] | undefined {
  if ("enum_id" in type) {
    const namedEnum = document.schema.enums.find((candidate) => candidate.id === type.enum_id);
    return namedEnum?.values.map((value) => value.name);
  }
  if (type.values !== undefined) {
    return type.values;
  }
  return findCatalogType(document.dialect, type.name)?.supports.includes("values") ? [] : undefined;
}

/** A column whose enum has no values yet (CO-09.6), worded as the design preview words it. */
function enumWithoutValues(document: Diagram): Issue[] {
  return document.schema.tables.flatMap((table) =>
    table.columns
      .filter((column) => columnEnumValues(document, column.type)?.length === 0)
      .map((column) => ({
        code: "enum_without_values",
        message: `${shownTableName(document, table)}.${column.name} is an enum with no values yet`,
        object_ids:
          "enum_id" in column.type
            ? [table.id, column.id, column.type.enum_id]
            : [table.id, column.id],
      })),
  );
}

/**
 * A primary key column as the design preview's key type reads it (`keyTypeOf`): flagged, or any
 * part of the table's primary index, so each column of a composite primary key counts.
 */
function isPrimaryKeyColumn(table: Table, column: Column): boolean {
  return (
    column.primary_key ||
    table.indexes.some(
      (index) =>
        index.kind === "primary" &&
        index.parts.some((part) => "column_id" in part && part.column_id === column.id),
    )
  );
}

/** A primary key, a unique column or the only column of a unique index (the preview's key type). */
function isUniqueColumn(table: Table, column: Column): boolean {
  return (
    isPrimaryKeyColumn(table, column) ||
    column.unique ||
    table.indexes.some(
      (index) =>
        index.kind === "unique" &&
        index.parts.length === 1 &&
        "column_id" in index.parts[0]! &&
        index.parts[0].column_id === column.id,
    )
  );
}

/** Every column that is the `from` end of a relationship: the diagram's foreign key columns. */
function foreignKeyColumnIds(document: Diagram): Set<string> {
  return new Set(
    document.schema.relationships.flatMap((relationship) => relationship.from.column_ids),
  );
}

/**
 * The key column a `<name>_id` column most likely points at, as the design preview finds it
 * (`suggestedLinkTarget`): the primary key of the first other table named `<name>`, `<name>s`,
 * `<name>es` or `<name>` with a final `y` as `ies`, or of the same table for `parent_id`.
 */
function suggestedLinkTarget(
  document: Diagram,
  table: Table,
  column: Column,
  linkedColumnIds: Set<string>,
): { table: Table; column: Column } | undefined {
  const match = /^(.+)_id$/.exec(column.name);
  if (!match || isPrimaryKeyColumn(table, column) || linkedColumnIds.has(column.id)) {
    return undefined;
  }
  const baseName = match[1] ?? "";
  const candidateNames = [baseName, `${baseName}s`, `${baseName}es`, baseName.replace(/y$/, "ies")];
  // `parent_id` is the usual self-reference (a tree of categories, comments, ...).
  const targetTable =
    baseName === "parent"
      ? table
      : document.schema.tables.find(
          (candidate) => candidate.id !== table.id && candidateNames.includes(candidate.name),
        );
  const targetColumn = targetTable?.columns.find((candidate) =>
    isPrimaryKeyColumn(targetTable, candidate),
  );
  return targetTable && targetColumn ? { table: targetTable, column: targetColumn } : undefined;
}

/** A `<name>_id` column with no relationship whose target the preview would link it to (EX-12.4). */
function idColumnWithoutRelationship(document: Diagram): Issue[] {
  const linkedColumnIds = foreignKeyColumnIds(document);
  return document.schema.tables.flatMap((table) =>
    table.columns.flatMap((column) => {
      const target = suggestedLinkTarget(document, table, column, linkedColumnIds);
      if (!target) {
        return [];
      }
      return [
        {
          code: "id_column_without_relationship",
          message: `${shownTableName(document, table)}.${column.name} looks like a foreign key but has no relationship`,
          object_ids: [table.id, column.id],
          suggested_link: { table_id: target.table.id, column_id: target.column.id },
        },
      ];
    }),
  );
}

/** A column is indexed when it is a primary key, unique, or the first part of an index. */
function isIndexed(table: Table, column: Column): boolean {
  if (isUniqueColumn(table, column)) {
    return true;
  }
  return table.indexes.some((index) => {
    const firstPart = index.parts[0];
    return firstPart !== undefined && "column_id" in firstPart && firstPart.column_id === column.id;
  });
}

/** A foreign key column that no index starts with, listed once per column (EX-12.4). */
function foreignKeyWithoutIndex(document: Diagram): Issue[] {
  const linkedColumnIds = foreignKeyColumnIds(document);
  return document.schema.tables.flatMap((table) =>
    table.columns
      .filter((column) => linkedColumnIds.has(column.id) && !isIndexed(table, column))
      .map((column) => ({
        code: "foreign_key_without_index",
        message: `${shownTableName(document, table)}.${column.name} is a foreign key without an index`,
        object_ids: [table.id, column.id],
      })),
  );
}

/**
 * A one-to-one relationship whose `from` column is neither a primary key nor unique, as the design
 * preview checks it: by the column's key type, so a unique index of that column alone counts and
 * one of several columns does not (EX-12.4).
 */
function oneToOneNotUnique(document: Diagram): Issue[] {
  return resolveEnds(document).flatMap(({ relationship, from }) => {
    const column = from.columns[0];
    if (relationship.kind !== "one_to_one" || !column || isUniqueColumn(from.table, column)) {
      return [];
    }
    return [
      {
        code: "one_to_one_not_unique",
        message: `${shownTableName(document, from.table)}.${column.name} is one-to-one but not unique`,
        object_ids: [from.table.id, column.id, relationship.id],
      },
    ];
  });
}

/**
 * Checks that name a column their table does not have, on the table or on one of its columns, each
 * name once (CO-20.6). Only a name where nothing but a column can stand is listed.
 */
function checkUnknownColumn(document: Diagram): Issue[] {
  return document.schema.tables.flatMap((table) =>
    checksOf(table).flatMap(({ columnIds, check }) =>
      unknownColumnNames(document.dialect, table, check.expression).map((name) => ({
        code: "check_unknown_column",
        message: `${checkLabel(document, table, check)} names ${name}, which is no column of the table`,
        object_ids: [table.id, ...columnIds, check.id],
      })),
    ),
  );
}

/**
 * A table in a schema of a dialect that has none: the file keeps the schema, the export writes the
 * table's name alone (DB-09.7).
 */
function schemaNotExported(document: Diagram): Issue[] {
  if (hasSchemas(document.dialect)) {
    return [];
  }
  const schemaNames = new Map(document.schema.schemas.map(({ id, name }) => [id, name]));
  return document.schema.tables
    .filter(({ schema_id: schemaId }) => schemaId !== null && schemaNames.has(schemaId))
    .map((table) => ({
      code: "schema_not_exported",
      message: `${table.name} is in the schema ${schemaNames.get(table.schema_id!)}, which ${dialectDisplayNames[document.dialect]} does not have; it is exported without it`,
      object_ids: [table.id],
    }));
}

export const warningRules: ValidationRule[] = [
  { code: "table_without_primary_key", severity: "warning", check: tableWithoutPrimaryKey },
  { code: "foreign_key_type_mismatch", severity: "warning", check: foreignKeyTypeMismatch },
  { code: "relationship_target_not_unique", severity: "warning", check: targetNotUnique },
  { code: "optional_mismatch", severity: "warning", check: optionalMismatch },
  { code: "index_name_too_long", severity: "warning", check: indexNameTooLong },
  { code: "unknown_type", severity: "warning", check: unknownType },
  { code: "enum_without_values", severity: "warning", check: enumWithoutValues },
  {
    code: "id_column_without_relationship",
    severity: "warning",
    check: idColumnWithoutRelationship,
  },
  { code: "foreign_key_without_index", severity: "warning", check: foreignKeyWithoutIndex },
  { code: "one_to_one_not_unique", severity: "warning", check: oneToOneNotUnique },
  { code: "check_unknown_column", severity: "warning", check: checkUnknownColumn },
  { code: "schema_not_exported", severity: "warning", check: schemaNotExported },
];
