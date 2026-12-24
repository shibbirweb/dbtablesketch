// Defaults for new diagrams and new objects (06-data-model.md; 09-core-interface.md: omitted
// fields take defaults from the data model and diagram settings).
import type {
  Column,
  ColumnType,
  Diagram,
  Dialect,
  Id,
  Relationship,
  Settings,
  Table,
} from "@dbtablesketch/core-protocol";

import { currentFormatVersion } from "@dbtablesketch/file-format";

import { CoreFailure } from "./core-failure";
import {
  checkFields,
  columnFieldChecks,
  isCheck,
  isIndex,
  isNonEmptyText,
  isRecord,
  isRecords,
  listOf,
  orNull,
  relationshipFieldChecks,
  settingsFieldChecks,
  tableFieldChecks,
  type FieldChecks,
} from "./field-checks";

/** New documents take the file format version this app writes (06-data-model.md). */
export const formatVersion = currentFormatVersion;
export const defaultTableWidth = 240;

/** `bigint` in its dialect's spelling (CO-18). */
export function defaultColumnType(dialect: Dialect): ColumnType {
  return { name: dialect === "sqlite" ? "integer" : "bigint", params: [], array_dims: 0 };
}

export function defaultSettings(dialect: Dialect): Settings {
  return {
    default_table_color: "auto",
    default_column_type: defaultColumnType(dialect),
    comments_collapsed: false,
    // Autosave on, at least every 20 seconds while editing goes on (DM-03.4).
    autosave_seconds: 20,
    // Crow's foot, as the design preview draws every line (owner, 2026-12-02).
    relationship_style: "crows_foot",
    code_relationships: "separate",
  };
}

export function newDiagram(input: {
  id: Id;
  name: string;
  dialect: Dialect;
  settings: Partial<Settings>;
  now: string;
  appVersion: string;
}): Diagram {
  return {
    format: "dbtablesketch",
    format_version: formatVersion,
    id: input.id,
    name: input.name,
    description: "",
    dialect: input.dialect,
    settings: { ...defaultSettings(input.dialect), ...structuredClone(input.settings) },
    schema: { schemas: [], enums: [], tables: [], relationships: [], groups: [], notes: [] },
    layout: { tables: {}, groups: {}, notes: {}, relationships: {} },
    dbml_text: null,
    meta: { created_at: input.now, updated_at: input.now, app_version: input.appVersion },
  };
}

export function checkSettings(settings: unknown, where: string): Partial<Settings> {
  return checkFields(settings, settingsFieldChecks, where) as Partial<Settings>;
}

function withId(checks: FieldChecks): FieldChecks {
  return { id: isNonEmptyText, ...checks };
}

function requireObject(value: unknown, where: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new CoreFailure("invalid_op", `${where}: expected an object`);
  }
  return value;
}

/**
 * A full column from a new column's fields; `id` and `name` are required. Without `type` it takes
 * the diagram's default column type (CO-18.2).
 */
export function buildColumn(fields: unknown, where: string, defaultType: ColumnType): Column {
  const given = requireObject(fields, where);
  checkFields(given, withId(columnFieldChecks), where);
  if (!isNonEmptyText(given.id) || typeof given.name !== "string") {
    throw new CoreFailure("invalid_op", `${where}: a new column needs id and name`);
  }
  return {
    id: given.id as Id,
    name: given.name,
    type: structuredClone(given.type ?? defaultType) as ColumnType,
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...(structuredClone(given) as Partial<Column>),
  };
}

const newTableFieldChecks: FieldChecks = {
  ...withId(tableFieldChecks),
  group_id: orNull(isNonEmptyText),
  columns: Array.isArray,
  indexes: listOf(isIndex),
  checks: listOf(isCheck),
  records: orNull(isRecords),
};

/** A full table from a new table's fields; its columns get their defaults too. */
export function buildTable(fields: unknown, where: string, defaultType: ColumnType): Table {
  const given = requireObject(fields, where);
  checkFields(given, newTableFieldChecks, where);
  if (!isNonEmptyText(given.id) || typeof given.name !== "string") {
    throw new CoreFailure("invalid_op", `${where}: a new table needs id and name`);
  }
  const columns = ((given.columns as unknown[] | undefined) ?? []).map((column, position) =>
    buildColumn(column, `${where}, column ${position}`, defaultType),
  );
  return {
    id: given.id as Id,
    schema_id: null,
    name: given.name,
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    indexes: [],
    checks: [],
    records: null,
    ...(structuredClone(given) as Partial<Table>),
    columns,
  };
}

const relationshipEndCheck = (value: unknown) =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  isNonEmptyText(value.table_id) &&
  Array.isArray(value.column_ids) &&
  value.column_ids.length > 0 &&
  value.column_ids.every(isNonEmptyText);

/** A full relationship from a new relationship's fields; `id`, `kind`, `from`, `to` required. */
export function buildRelationship(fields: unknown, where: string): Relationship {
  const given = requireObject(fields, where);
  checkFields(
    given,
    { ...withId(relationshipFieldChecks), from: relationshipEndCheck, to: relationshipEndCheck },
    where,
  );
  if (!isNonEmptyText(given.id) || !given.kind || !given.from || !given.to) {
    throw new CoreFailure("invalid_op", `${where}: a new relationship needs id, kind, from and to`);
  }
  return {
    id: given.id as Id,
    name: null,
    kind: given.kind as Relationship["kind"],
    from: given.from as Relationship["from"],
    to: given.to as Relationship["to"],
    from_optional: false,
    to_optional: false,
    on_delete: null,
    on_update: null,
    color: null,
    comment: "",
    ...(structuredClone(given) as Partial<Relationship>),
  };
}
