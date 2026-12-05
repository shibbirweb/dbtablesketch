// The diagram document (docs/plans/06-data-model.md). Field names are snake_case because they
// are the JSON file format and, later, the Rust core's types (generated with ts-rs).

/** UUIDv7 string (06-data-model.md, IDs). */
export type Id = string;

/** CSS hex color such as `#3b82f6`. */
export type Color = string;

export type Dialect = "mysql" | "mariadb" | "postgresql" | "sqlserver" | "sqlite";

export type Diagram = {
  format: "dbtablesketch";
  format_version: number;
  id: Id;
  name: string;
  description: string;
  dialect: Dialect;
  settings: Settings;
  schema: SchemaSection;
  layout: Layout;
  meta: Meta;
};

export type RelationshipStyle = "labels" | "crows_foot";

export type Settings = {
  default_table_color: Color | "auto";
  default_column_type: ColumnType;
  comments_collapsed: boolean;
  autosave_seconds: number | null;
  relationship_style: RelationshipStyle;
};

export type Meta = { created_at: string; updated_at: string; app_version: string };

export type SchemaSection = {
  schemas: Schema[];
  enums: Enum[];
  tables: Table[];
  relationships: Relationship[];
  groups: Group[];
  notes: Note[];
};

export type Schema = { id: Id; name: string; comment: string };

export type EnumValue = { name: string; comment: string };

export type Enum = {
  id: Id;
  schema_id: Id | null;
  name: string;
  values: EnumValue[];
  comment: string;
};

export type Table = {
  id: Id;
  schema_id: Id | null;
  name: string;
  alias: string | null;
  comment: string;
  color: Color | null;
  group_id: Id | null;
  columns: Column[];
  indexes: Index[];
  checks: Check[];
  records: Records | null;
};

/** A type from the dialect's catalog (or a custom name), or a named enum. */
export type ColumnType =
  | { name: string; params: (number | string)[]; array_dims: number; values?: string[] }
  | { enum_id: Id; array_dims: number };

export type Default =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "boolean"; value: boolean }
  | { kind: "null" }
  | { kind: "expression"; value: string };

export type Column = {
  id: Id;
  name: string;
  type: ColumnType;
  nullable: boolean;
  primary_key: boolean;
  unique: boolean;
  auto_increment: boolean;
  identity: { seed: number; increment: number } | null;
  unsigned: boolean;
  default: Default | null;
  checks: Check[];
  comment: string;
};

export type SortOrder = "asc" | "desc";

/**
 * One part of an index: a column or an expression.
 * `length`: a MySQL prefix length, the first characters (bytes for binary types) the index reads;
 * PostgreSQL has none and leaves it out on export.
 */
export type IndexPart =
  { column_id: Id; order: SortOrder; length?: number } | { expression: string; order: SortOrder };

export type Index = {
  id: Id;
  name: string | null;
  kind: "index" | "unique" | "primary";
  method: string | null;
  parts: IndexPart[];
  comment: string;
};

export type Check = { id: Id; name: string | null; expression: string };

export type RecordValue = string | number | boolean | null | { expression: string };

export type Records = { columns: Id[]; rows: RecordValue[][] };

export type RelationshipKind = "many_to_one" | "one_to_one" | "many_to_many";

export type ReferentialAction = "cascade" | "restrict" | "set_null" | "set_default" | "no_action";

export type RelationshipEnd = { table_id: Id; column_ids: Id[] };

export type Relationship = {
  id: Id;
  name: string | null;
  kind: RelationshipKind;
  from: RelationshipEnd;
  to: RelationshipEnd;
  from_optional: boolean;
  to_optional: boolean;
  on_delete: ReferentialAction | null;
  on_update: ReferentialAction | null;
  color: Color | null;
  comment: string;
};

export type Group = { id: Id; name: string; color: Color | null; comment: string };

/** One of the 8 note palette names (SN-02); the names are fixed with the theme tokens in Phase 1. */
export type NoteColor = string;

export type FontSize = "s" | "m" | "l" | "xl";

export type Note = {
  id: Id;
  name: string | null;
  content: string;
  color: NoteColor;
  font_size: FontSize;
  group_id: Id | null;
};

export type Layout = {
  /** `locked`: the table stays where it is (TB-14, format version 3). */
  tables: Record<Id, { x: number; y: number; width: number; collapsed: boolean; locked: boolean }>;
  groups: Record<Id, { x: number; y: number; width: number; height: number; collapsed: boolean }>;
  notes: Record<Id, { x: number; y: number; width: number; height: number }>;
  /**
   * Only relationships whose line was dragged (RL-09.2: the bend point from the route's middle),
   * shaped by hand (RL-12, format version 4: the route) or whose flow was reversed (RL-04.2,
   * format version 2). An entry holds at least one of them, and never both a bend and a route.
   */
  relationships: Record<Id, RelationshipLayout>;
};

/** A relationship line's layout entry (`layout.relationships`). */
export type RelationshipLayout = {
  bend?: { dx: number; dy: number };
  route?: RelationshipRoute;
  flow_reversed?: true;
};

/**
 * A line shaped by hand (RL-12, format version 4), as the design preview's `ManualRoute`: the
 * table sides it leaves and enters by, the x of each vertical run and the y of each horizontal
 * run between them (one fewer), in absolute canvas units. The first and last runs stay on the
 * column rows, so the line follows its tables when they move.
 */
export type RelationshipRoute = {
  from_side: "left" | "right";
  to_side: "left" | "right";
  vertical_xs: number[];
  horizontal_ys: number[];
};

/** Makes every field optional except the listed ones: new objects omit fields that have defaults. */
export type WithDefaults<T, Required extends keyof T> = Partial<T> & Pick<T, Required>;
