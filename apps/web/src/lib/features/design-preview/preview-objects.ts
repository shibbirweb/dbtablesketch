// Objects of a diagram of the current file format as design preview objects: the reverse of
// `preview-document.ts`, for the tables, relationships, enums, groups and notes an import added
// (IM-03, the preview's import source). Lookups (a column's named enum) read the whole document,
// so an imported column may use an enum the diagram already had.
import type {
  Column,
  ColumnType,
  Default,
  Diagram,
  Index,
  Layout,
  Note,
  Relationship,
  RelationshipLayout,
  Table,
} from "@dbtablesketch/core-protocol";

import { tableColorName as paletteColorName } from "#lib/features/canvas/table-colors.ts";
import { noteFontSizeFromCore } from "#lib/features/canvas-ui/note-styles.ts";
import { identityOf } from "#lib/features/tables-panel/identity-rules.ts";

import {
  groupColorNames,
  noteColorNames,
  tableColorNames,
  type ColumnKeyType,
  type GroupColorName,
  type LineColor,
  type NoteColorName,
  type NoteFontSize,
  type SampleCheck,
  type SampleColumn,
  type SampleEnum,
  type SampleGroup,
  type SampleIndex,
  type SampleNote,
  type SampleRelationship,
  type SampleSchema,
  type SampleTable,
  type TableColorName,
} from "./sample-schema.ts";

export type ImportedPreviewObjects = {
  tables: SampleTable[];
  relationships: SampleRelationship[];
  enums: SampleEnum[];
  schemas: SampleSchema[];
  groups: SampleGroup[];
  notes: SampleNote[];
};

/** What an import's Override replaced on the preview (IM-03.1, IM-11.2). */
export type ReplacedPreviewObjects = {
  removedTableIds: string[];
  removedGroupIds: string[];
  /** Enums that kept their id and took the file's values. */
  overriddenEnums: SampleEnum[];
};

/** A new table's color on the preview (`PreviewDiagram.addTable`), for a color it has no name for. */
const fallbackTableColor: TableColorName = "blue";
const fallbackGroupColor: GroupColorName = "blue";
const fallbackNoteColor: NoteColorName = "yellow";

/** The preview's name for a stored table color: one of its six, else blue. */
function tableColorName(hex: string | null): TableColorName {
  const name = paletteColorName(hex);
  return tableColorNames.find((candidate) => candidate === name) ?? fallbackTableColor;
}

/** The preview's name for a stored group color: one of its twelve, else blue. */
function groupColorName(hex: string | null): GroupColorName {
  const name = paletteColorName(hex);
  return groupColorNames.find((candidate) => candidate === name) ?? fallbackGroupColor;
}

function noteColorName(color: string): NoteColorName {
  return noteColorNames.find((candidate) => candidate === color) ?? fallbackNoteColor;
}

function noteFontSize(size: Note["font_size"]): NoteFontSize {
  return noteFontSizeFromCore[size];
}

/** `varchar(255)`, `numeric(10, 2)` or `text[]`: a type as the preview writes it. */
function typeText(type: Exclude<ColumnType, { enum_id: string }>): string {
  const params = type.params.length > 0 ? `(${type.params.join(", ")})` : "";
  return `${type.name}${params}${"[]".repeat(type.array_dims)}`;
}

/** A default as the preview writes it: a quoted string, a number or an expression. */
function defaultText(value: Default | null): string | undefined {
  if (value === null) {
    return undefined;
  }
  switch (value.kind) {
    case "string":
      return `'${value.value}'`;
    case "number":
      return String(value.value);
    case "boolean":
      return String(value.value);
    case "null":
      return "NULL";
    case "expression":
      return value.value;
  }
}

function columnIdsOf(index: Index): string[] {
  return index.parts.flatMap((part) => ("column_id" in part ? [part.column_id] : []));
}

function hasExpressionPart(index: Index): boolean {
  return index.parts.some((part) => "expression" in part);
}

/**
 * Primary key (a flag or a part of the primary index), unique, or the only column of a
 * one-column index; foreign keys are not a key type, they come from relationships.
 */
function keyTypeOf(column: Column, table: Table): ColumnKeyType {
  const isPrimaryIndexPart = table.indexes.some(
    (index) => index.kind === "primary" && columnIdsOf(index).includes(column.id),
  );
  if (column.primary_key || isPrimaryIndexPart) {
    return "primary";
  }
  if (column.unique) {
    return "unique";
  }
  const oneColumnIndexes = table.indexes.filter(
    (index) =>
      index.kind !== "primary" &&
      index.parts.length === 1 &&
      !hasExpressionPart(index) &&
      columnIdsOf(index)[0] === column.id,
  );
  if (oneColumnIndexes.some((index) => index.kind === "unique")) {
    return "unique";
  }
  if (oneColumnIndexes.length > 0) {
    return "index";
  }
  return "none";
}

/** Indexes of two or more columns; one-column indexes are the column's key type instead. */
function previewIndexes(table: Table): SampleIndex[] {
  return table.indexes
    .filter((index) => index.kind !== "primary")
    .filter((index) => !hasExpressionPart(index) && index.parts.length >= 2)
    .map((index) => ({
      id: index.id,
      columnIds: columnIdsOf(index),
      isUnique: index.kind === "unique",
    }));
}

/** The checks of a column or a table, left out when it has none. */
function previewChecks(checks: readonly SampleCheck[]): { checks?: SampleCheck[] } {
  return checks.length === 0 ? {} : { checks: checks.map((check) => ({ ...check })) };
}

function previewColumn(column: Column, table: Table, document: Diagram): SampleColumn {
  const comment = column.comment === "" ? {} : { comment: column.comment };
  const defaultValue = defaultText(column.default);
  const identity = document.dialect === "sqlserver" ? identityOf(column) : null;
  const attributes = {
    ...(column.unsigned ? { isUnsigned: true } : {}),
    ...(column.auto_increment || column.identity !== null ? { isAutoIncrement: true } : {}),
    ...(identity ? { identity: { ...identity } } : {}),
    ...(defaultValue === undefined ? {} : { defaultValue }),
    ...previewChecks(column.checks),
  };
  const base = {
    id: column.id,
    name: column.name,
    keyType: keyTypeOf(column, table),
    isNullable: column.nullable,
    ...comment,
    ...attributes,
  };
  if ("enum_id" in column.type) {
    const enumId = column.type.enum_id;
    const namedEnum = document.schema.enums.find((candidate) => candidate.id === enumId);
    return { ...base, type: namedEnum?.name ?? enumId, enumId };
  }
  return {
    ...base,
    type: typeText(column.type),
    ...(column.type.values ? { enumValues: [...column.type.values] } : {}),
  };
}

function previewTable(table: Table, layout: Layout, document: Diagram): SampleTable {
  const position = layout.tables[table.id] ?? {
    x: 0,
    y: 0,
    width: 240,
    collapsed: false,
    locked: false,
  };
  return {
    id: table.id,
    name: table.name,
    color: tableColorName(table.color),
    ...(table.schema_id ? { schemaId: table.schema_id } : {}),
    ...(table.group_id ? { groupId: table.group_id } : {}),
    ...(table.comment === "" ? {} : { comment: table.comment }),
    x: position.x,
    y: position.y,
    width: position.width,
    ...(position.collapsed ? { isCollapsed: true } : {}),
    ...(position.locked ? { isLocked: true } : {}),
    columns: table.columns.map((column) => previewColumn(column, table, document)),
    indexes: previewIndexes(table),
    ...previewChecks(table.checks),
  };
}

/** A line between the first column of each end; null when an end has none. */
function previewRelationship(
  relationship: Relationship,
  layout: Layout,
): SampleRelationship | null {
  const fromColumnId = relationship.from.column_ids[0];
  const toColumnId = relationship.to.column_ids[0];
  if (!fromColumnId || !toColumnId) {
    return null;
  }
  return {
    id: relationship.id,
    kind: relationship.kind,
    ...(relationship.name ? { constraintName: relationship.name } : {}),
    fromOptional: relationship.from_optional,
    toOptional: relationship.to_optional,
    onDelete: relationship.on_delete,
    onUpdate: relationship.on_update,
    fromTableId: relationship.from.table_id,
    fromColumnId,
    toTableId: relationship.to.table_id,
    toColumnId,
    ...lineColor(relationship.color),
    ...lineShape(layout.relationships[relationship.id]),
  };
}

/** A line's color as a palette name; a color outside the palette stays as it is (RL-13.2). */
function lineColor(hex: string | null): Pick<SampleRelationship, "color"> {
  return hex ? { color: paletteColorName(hex) ?? (hex as LineColor) } : {};
}

/** A line's bend, hand-shaped route and reversed flow, as the preview keeps them. */
function lineShape(
  lineLayout: RelationshipLayout | undefined,
): Pick<SampleRelationship, "bend" | "route" | "isFlowReversed"> {
  if (!lineLayout) {
    return {};
  }
  const { bend, route, flow_reversed: isFlowReversed } = lineLayout;
  return {
    ...(route
      ? {
          route: {
            fromSide: route.from_side,
            toSide: route.to_side,
            verticalXs: [...route.vertical_xs],
            horizontalYs: [...route.horizontal_ys],
          },
        }
      : bend
        ? { bend: { x: bend.dx, y: bend.dy } }
        : {}),
    ...(isFlowReversed ? { isFlowReversed: true } : {}),
  };
}

/** The objects with the given ids, as preview objects. */
export function previewObjectsFromDocument(
  document: Diagram,
  objectIds: readonly string[],
): ImportedPreviewObjects {
  const isListed = (object: { id: string }) => objectIds.includes(object.id);
  const { schema, layout } = document;
  return {
    tables: schema.tables.filter(isListed).map((table) => previewTable(table, layout, document)),
    relationships: schema.relationships
      .filter(isListed)
      .map((relationship) => previewRelationship(relationship, layout))
      .filter((relationship) => relationship !== null),
    enums: schema.enums.filter(isListed).map((namedEnum) => ({
      id: namedEnum.id,
      name: namedEnum.name,
      values: namedEnum.values.map((value) => value.name),
    })),
    schemas: schema.schemas.filter(isListed).map(({ id, name }) => ({ id, name })),
    groups: schema.groups.filter(isListed).map((group) => ({
      id: group.id,
      name: group.name,
      color: groupColorName(group.color),
    })),
    notes: schema.notes.filter(isListed).map((note) => {
      const box = layout.notes[note.id] ?? { x: 0, y: 0, width: 200, height: 120 };
      return {
        id: note.id,
        text: note.content,
        color: noteColorName(note.color),
        fontSize: noteFontSize(note.font_size),
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
      };
    }),
  };
}
