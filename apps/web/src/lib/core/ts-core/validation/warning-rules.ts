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
import { findCatalogType, hasTypeCatalog, isKnownType } from "../type-catalog";
import { nameKey, type ValidationRule } from "./validation-rule";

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
      message: `${table.name} has no primary key`,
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
 * name or an alias (`int` is PostgreSQL's `integer`), the name itself for a custom type, a named
 * enum by its id, each with its array dimensions.
 */
function canonicalTypeName(dialect: Dialect, column: Column): string {
  const type = column.type;
  const name =
    "enum_id" in type
      ? `enum:${type.enum_id}`
      : (findCatalogType(dialect, type.name)?.name ?? nameKey(type.name));
  return `${name}${"[]".repeat(type.array_dims)}`;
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
          message: `${from.table.name}.${column.name} and ${to.table.name}.${target.name} have different types`,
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
      message: `Relationship ${relationship.name ?? relationship.id} points to columns of ${to.table.name} that are not a primary key or unique`,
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
          ? `Relationship ${relationship.name ?? relationship.id} is optional, but its foreign key in ${from.table.name} is not nullable`
          : `Relationship ${relationship.name ?? relationship.id} is required, but its foreign key in ${from.table.name} is nullable`,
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
        message: `Index ${index.name} in table ${table.name} is longer than ${limit} characters`,
        object_ids: [table.id, index.id],
      })),
  );
}

const dialectNames: Record<Dialect, string> = {
  mysql: "MySQL",
  mariadb: "MariaDB",
  postgresql: "PostgreSQL",
  sqlserver: "SQL Server",
  sqlite: "SQLite",
};

/** Named enum columns are always known, so the unknown type rule never looks up an enum's name. */
const noEnumNames: ReadonlyMap<string, string> = new Map();

/**
 * A column type the dialect's catalog does not know is kept as a custom type and flagged, worded
 * as the design preview's custom type issue.
 */
function unknownType(document: Diagram): Issue[] {
  if (!hasTypeCatalog(document.dialect)) {
    return [];
  }
  return document.schema.tables.flatMap((table) =>
    table.columns
      .filter((column) => !isKnownType(document.dialect, column.type))
      .map((column) => ({
        code: "unknown_type",
        message: `${table.name}.${column.name} uses ${columnTypeText(column.type, noEnumNames)}, which is not a ${dialectNames[document.dialect]} type; it is kept as a custom type`,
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
        message: `${table.name}.${column.name} is an enum with no values yet`,
        object_ids:
          "enum_id" in column.type
            ? [table.id, column.id, column.type.enum_id]
            : [table.id, column.id],
      })),
  );
}

export const warningRules: ValidationRule[] = [
  { code: "table_without_primary_key", severity: "warning", check: tableWithoutPrimaryKey },
  { code: "foreign_key_type_mismatch", severity: "warning", check: foreignKeyTypeMismatch },
  { code: "relationship_target_not_unique", severity: "warning", check: targetNotUnique },
  { code: "optional_mismatch", severity: "warning", check: optionalMismatch },
  { code: "index_name_too_long", severity: "warning", check: indexNameTooLong },
  { code: "unknown_type", severity: "warning", check: unknownType },
  { code: "enum_without_values", severity: "warning", check: enumWithoutValues },
];
