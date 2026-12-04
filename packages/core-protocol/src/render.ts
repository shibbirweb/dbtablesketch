// What the canvas draws (09-core-interface.md, Viewing: viewport subscription).
import type { Default, Color, Id, RelationshipKind, RelationshipRoute } from "./model";

export type ObjectKind = "table" | "group" | "note";

/** The light index of every object, sent once on open and then patched. */
export type IndexEntry = {
  id: Id;
  kind: ObjectKind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  group_id: Id | null;
  /**
   * A table's or group's color (hex, or null), a note's color name: for lists that show many
   * objects at once, such as the several-tables Inspector (SE-06.2, added 2026-12-02).
   */
  color: string | null;
  /** A table or group drawn as its header only (CV-12, TB-13); false for notes. */
  collapsed: boolean;
  /** A table locked in place (TB-14): moves and Reset all positions leave it; false for others. */
  locked: boolean;
  /** A table's number of columns, for the Tables list's closed rows (GR-10); 0 for others. */
  column_count: number;
  /**
   * A table's height with its key columns only, as Keys only draws it (CV-22), for the minimap
   * (CV-04); `h` for a collapsed table, 0 for groups and notes.
   */
  keys_h: number;
};

export type Rect = { x: number; y: number; w: number; h: number };

/** Level of detail, chosen by the UI (11-ui-architecture.md owns the zoom cut-offs). */
export type Detail = "full" | "keys" | "compact";

export type Scope = "all" | { ids: Id[] };

export type ColumnRender = {
  id: Id;
  name: string;
  type: string;
  primary_key: boolean;
  foreign_key: boolean;
  unique: boolean;
  /** The column alone is a plain index (the Index key type, IX-01). */
  indexed: boolean;
  nullable: boolean;
  has_comment: boolean;
  /** The comment text, for its tooltip and for Show comments (CO-12.1, CO-12.3); empty for none. */
  comment: string;
  /**
   * An enum or set column's values: its own (MySQL `enum('a','b')`) or its named enum's
   * (PostgreSQL); null for any other type. The canvas cuts such a type short and lists the
   * values in its tooltip, as the design preview does (CV-19).
   */
  enum_values: string[] | null;
  /** The column's attributes the canvas shows as badges, as the design preview does (CO-04.3). */
  auto_increment: boolean;
  default: Default | null;
};

/** Table render data at any level; `columns` and `indexes` depend on the level. */
export type TableRender = {
  kind: "table";
  id: Id;
  name: string;
  color: Color | null;
  x: number;
  y: number;
  w: number;
  h: number;
  collapsed: boolean;
  /** Locked in place (TB-14): a lock icon, no resize handles, never moved. */
  locked: boolean;
  column_count: number;
  relationship_count: number;
  has_comment: boolean;
  /** The table comment, drawn under the header with Show comments (CO-12.3); empty for none. */
  comment: string;
  /** The table's group, or null; the canvas makes the table a child of its group's node. */
  group_id: Id | null;
  /** All columns at `full`, key columns at `keys`, none at `compact`. */
  columns: ColumnRender[];
  /** Composite and non-key index names at `full`. */
  indexes: { id: Id; name: string; kind: "index" | "unique" | "primary" }[];
  /** The far end of a relationship whose table is outside the view rectangle. */
  stub?: true;
};

export type RelationshipRender = {
  kind: "relationship";
  id: Id;
  name: string | null;
  relationship_kind: RelationshipKind;
  /** Each end names the column it uses; the UI falls back to the table handle. */
  from: { table_id: Id; column_id: Id };
  to: { table_id: Id; column_id: Id };
  from_optional: boolean;
  to_optional: boolean;
  color: Color | null;
  /** The bend point the line is routed through, from the automatic route's middle (RL-09.2). */
  bend: { dx: number; dy: number } | null;
  /** The line shaped by hand (RL-12), or null; a line has a route or a bend, never both. */
  route: RelationshipRoute | null;
  /** The selected line's dashes flow from the referenced column to the foreign key (RL-04.2). */
  flow_reversed: boolean;
};

export type GroupRender = {
  kind: "group";
  id: Id;
  name: string;
  color: Color | null;
  x: number;
  y: number;
  w: number;
  h: number;
  collapsed: boolean;
};

export type NoteRender = {
  kind: "note";
  id: Id;
  content: string;
  color: string;
  font_size: "s" | "m" | "l" | "xl";
  x: number;
  y: number;
  w: number;
  h: number;
};

export type RenderData = TableRender | RelationshipRender | GroupRender | NoteRender;
