// The design preview's two samples (`features/design-preview/sample-schema.ts` and
// `sample-blog.ts`) as diagram files for the real editor (CV-19.3, 11-ui-architecture.md, Design
// preview parity): the same tables, columns, colors, positions, widths, groups, notes and lines,
// with the preview's own ids, so both canvases can be compared object by object. A line's bend
// (RL-09.2) or hand-shaped route (RL-12), a reversed flow (RL-04.2) and a locked table (TB-14)
// are kept.
// `build-preview-fixtures.ts` writes the files; `preview-fixtures.test.ts` fails when a sample
// changed and the files were not rebuilt.
import type {
  Column,
  ColumnType,
  Default,
  Diagram,
  Enum,
  Group,
  Index,
  Layout,
  Note,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { groupRegion } from "#lib/features/design-preview/canvas/table-geometry.ts";
import { blogSample } from "#lib/features/design-preview/sample-blog.ts";
import {
  onlineShopSample,
  type NoteFontSize,
  type SampleColumn,
  type SampleDiagramData,
  type SampleTable,
} from "#lib/features/design-preview/sample-schema.ts";
import { tableColors } from "#lib/features/canvas/table-colors.ts";

export type PreviewSampleId = "online-shop" | "blog";

/** Each fixture: the preview's sample, the diagram's id and name in the real editor. */
export const previewFixtures: Record<
  PreviewSampleId,
  { sample: () => SampleDiagramData; diagramId: string; diagramName: string; fileName: string }
> = {
  "online-shop": {
    sample: onlineShopSample,
    diagramId: "design-parity-online-shop",
    diagramName: "Online shop",
    fileName: "online-shop.dbts.json",
  },
  blog: {
    sample: blogSample,
    diagramId: "design-parity-blog",
    diagramName: "Blog",
    fileName: "blog.dbts.json",
  },
};

const fontSizes: Record<NoteFontSize, Note["font_size"]> = {
  small: "s",
  medium: "m",
  large: "l",
  extraLarge: "xl",
};

function paletteHex(colorName: string): string {
  const color = tableColors.find((candidate) => candidate.name === colorName);
  if (!color) {
    throw new Error(`The table palette has no color named ${colorName}`);
  }
  return color.hex;
}

/** `varchar(255)` to a name and its parameters; enum values and named enums kept apart. */
function columnType(column: SampleColumn): ColumnType {
  if (column.enumId) {
    return { enum_id: column.enumId, array_dims: 0 };
  }
  const match = /^([a-z_ ]+?)(?:\((.*)\))?$/.exec(column.type);
  if (!match) {
    throw new Error(`Cannot read the column type ${column.type}`);
  }
  const params = (match[2] ?? "")
    .split(",")
    .map((param) => param.trim())
    .filter((param) => param !== "")
    .map((param) => (/^\d+$/.test(param) ? Number(param) : param));
  return {
    name: match[1]!,
    params,
    array_dims: 0,
    ...(column.enumValues ? { values: column.enumValues } : {}),
  };
}

/** A default as the preview writes it: a quoted string, a number or an expression. */
function columnDefault(defaultValue: string | undefined): Default | null {
  if (defaultValue === undefined) {
    return null;
  }
  const quoted = /^'(.*)'$/.exec(defaultValue);
  if (quoted) {
    return { kind: "string", value: quoted[1]! };
  }
  if (/^-?\d+(\.\d+)?$/.test(defaultValue)) {
    return { kind: "number", value: Number(defaultValue) };
  }
  return { kind: "expression", value: defaultValue };
}

/** More than one primary key column is a composite key: a primary index, not column flags. */
function hasCompositePrimaryKey(table: SampleTable): boolean {
  return table.columns.filter((column) => column.keyType === "primary").length > 1;
}

function fixtureColumn(column: SampleColumn, isCompositeKeyPart: boolean): Column {
  return {
    id: column.id,
    name: column.name,
    type: columnType(column),
    nullable: column.isNullable,
    primary_key: column.keyType === "primary" && !isCompositeKeyPart,
    unique: column.keyType === "unique",
    auto_increment: column.isAutoIncrement ?? false,
    identity: null,
    unsigned: column.isUnsigned ?? false,
    default: columnDefault(column.defaultValue),
    checks: [],
    comment: column.comment ?? "",
  };
}

/** A column with the `index` key type gets a one-column index, as the preview shows it. */
function fixtureIndexes(table: SampleTable): Index[] {
  const singleColumnIndexes = table.columns
    .filter((column) => column.keyType === "index")
    .map((column): Index => ({
      id: `${column.id}.index`,
      name: null,
      kind: "index",
      method: null,
      parts: [{ column_id: column.id, order: "asc" }],
      comment: "",
    }));
  const sampleIndexes = table.indexes.map((index): Index => ({
    id: index.id,
    name: null,
    kind: index.isUnique ? "unique" : "index",
    method: null,
    parts: index.columnIds.map((columnId) => ({ column_id: columnId, order: "asc" })),
    comment: "",
  }));
  const primaryKeyColumns = table.columns.filter((column) => column.keyType === "primary");
  const compositePrimaryKey: Index[] = hasCompositePrimaryKey(table)
    ? [
        {
          id: `${table.id}.primary`,
          name: null,
          kind: "primary",
          method: null,
          parts: primaryKeyColumns.map((column) => ({ column_id: column.id, order: "asc" })),
          comment: "",
        },
      ]
    : [];
  return [...compositePrimaryKey, ...singleColumnIndexes, ...sampleIndexes];
}

/**
 * The fixture id of a preview group: its own, or `<id>-group` when a table has the same id (the
 * Blog's Media group and media table), since ids are unique across a diagram's objects.
 */
export function fixtureGroupId(tables: readonly SampleTable[], groupId: string): string {
  return tables.some((table) => table.id === groupId) ? `${groupId}-group` : groupId;
}

function fixtureTable(table: SampleTable, tables: readonly SampleTable[]): Table {
  return {
    id: table.id,
    schema_id: null,
    name: table.name,
    alias: null,
    comment: table.comment ?? "",
    color: paletteHex(table.color),
    group_id: table.groupId ? fixtureGroupId(tables, table.groupId) : null,
    columns: table.columns.map((column) => fixtureColumn(column, hasCompositePrimaryKey(table))),
    indexes: fixtureIndexes(table),
    checks: [],
    records: null,
  };
}

/** The preview's sample as a diagram of the current file format. */
export function buildPreviewFixture(sampleId: PreviewSampleId): Diagram {
  const fixture = previewFixtures[sampleId];
  const sample = fixture.sample();
  const enums: Enum[] = sample.enums.map((sampleEnum) => ({
    id: sampleEnum.id,
    schema_id: null,
    name: sampleEnum.name,
    values: sampleEnum.values.map((value) => ({ name: value, comment: "" })),
    comment: "",
  }));
  const relationships: Relationship[] = sample.relationships.map((relationship) => ({
    id: relationship.id,
    name: null,
    kind: relationship.kind,
    from: { table_id: relationship.fromTableId, column_ids: [relationship.fromColumnId] },
    to: { table_id: relationship.toTableId, column_ids: [relationship.toColumnId] },
    from_optional: relationship.fromOptional,
    to_optional: relationship.toOptional,
    on_delete: relationship.onDelete,
    on_update: relationship.onUpdate,
    color: null,
    comment: "",
  }));
  const groups: Group[] = sample.groups.map((group) => ({
    id: fixtureGroupId(sample.tables, group.id),
    name: group.name,
    color: paletteHex(group.color),
    comment: "",
  }));
  const notes: Note[] = sample.notes.map((note) => ({
    id: note.id,
    name: null,
    content: note.text,
    color: note.color,
    font_size: fontSizes[note.fontSize],
    group_id: null,
  }));
  const layout: Layout = { tables: {}, groups: {}, notes: {}, relationships: {} };
  for (const table of sample.tables) {
    layout.tables[table.id] = {
      x: table.x,
      y: table.y,
      width: table.width,
      collapsed: table.isCollapsed ?? false,
      locked: table.isLocked ?? false,
    };
  }
  for (const group of sample.groups) {
    const region = groupRegion(sample.tables.filter((table) => table.groupId === group.id));
    if (region) {
      layout.groups[fixtureGroupId(sample.tables, group.id)] = { ...region, collapsed: false };
    }
  }
  for (const note of sample.notes) {
    layout.notes[note.id] = { x: note.x, y: note.y, width: note.width, height: note.height };
  }
  for (const relationship of sample.relationships) {
    // A line has a bend or a route, never both; the preview draws the route when it has one.
    const shape = relationship.route
      ? {
          route: {
            from_side: relationship.route.fromSide,
            to_side: relationship.route.toSide,
            vertical_xs: [...relationship.route.verticalXs],
            horizontal_ys: [...relationship.route.horizontalYs],
          },
        }
      : relationship.bend
        ? { bend: { dx: relationship.bend.x, dy: relationship.bend.y } }
        : {};
    const flow = relationship.isFlowReversed ? { flow_reversed: true as const } : {};
    if ("bend" in shape || "route" in shape || "flow_reversed" in flow) {
      layout.relationships[relationship.id] = { ...shape, ...flow };
    }
  }
  return {
    format: "dbtablesketch",
    format_version: 4,
    id: fixture.diagramId,
    name: fixture.diagramName,
    description: "The design preview's sample, for the pixel comparison (CV-19.3).",
    dialect: sample.dialect,
    settings: {
      default_table_color: "auto",
      default_column_type: {
        name: sample.dialect === "mysql" ? "int" : "bigint",
        params: [],
        array_dims: 0,
      },
      comments_collapsed: false,
      autosave_seconds: null,
      relationship_style: "crows_foot",
    },
    schema: {
      schemas: [],
      enums,
      tables: sample.tables.map((table) => fixtureTable(table, sample.tables)),
      relationships,
      groups,
      notes,
    },
    layout,
    meta: {
      created_at: "2026-12-02T00:00:00Z",
      updated_at: "2026-12-02T00:00:00Z",
      app_version: "0.1.0",
    },
  };
}
