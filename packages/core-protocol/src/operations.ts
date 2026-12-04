// Operations inside an `apply` batch (09-core-interface.md, Editing: apply). A batch is atomic
// and one undo step. New objects carry client-made ids; omitted fields take defaults. Updates
// carry only the fields that change, in `set`.
import type { Exact } from "./exact";
import type {
  Check,
  Column,
  ColumnType,
  Dialect,
  Enum,
  Group,
  Id,
  Index,
  Note,
  RecordValue,
  Records,
  Relationship,
  RelationshipRoute,
  Schema,
  Settings,
  Table,
  WithDefaults,
} from "./model";

type NewTable = WithDefaults<Omit<Table, "columns" | "indexes" | "checks">, "id" | "name"> & {
  columns?: NewColumn[];
  indexes?: Index[];
  checks?: Check[];
};
/** `type` defaults to the diagram's `default_column_type` setting (CO-18.2). */
type NewColumn = WithDefaults<Column, "id" | "name">;
type Position = { x: number; y: number };

export type OperationMap = {
  "diagram.update": { set: Partial<{ name: string; description: string }> };
  "settings.update": { set: Partial<Settings> };
  "dialect.change": { dialect: Dialect };

  "schema.add": { schema: Schema };
  "schema.update": { id: Id; set: Partial<Omit<Schema, "id">> };
  "schema.delete": { id: Id };
  "enum.add": { enum: Enum };
  "enum.update": { id: Id; set: Partial<Omit<Enum, "id">> };
  "enum.delete": { id: Id };

  "table.add": { table: NewTable; position?: Position };
  "table.update": {
    id: Id;
    set: Partial<Pick<Table, "name" | "comment" | "color" | "alias" | "schema_id">>;
  };
  "table.delete": { id: Id };
  "table.duplicate": { id: Id; new_id: Id; id_map: Record<Id, Id>; position?: Position };

  "column.add": { table_id: Id; index?: number; column: NewColumn };
  "column.update": { id: Id; set: Partial<Omit<Column, "id">> };
  "column.delete": { id: Id };
  "column.move": { id: Id; index: number };

  "index.add": { table_id: Id; index: Index };
  "index.update": { id: Id; set: Partial<Omit<Index, "id">> };
  "index.delete": { id: Id };
  "index.move": { id: Id; index: number };
  "check.add": { parent_id: Id; check: Check };
  "check.update": { id: Id; set: Partial<Omit<Check, "id">> };
  "check.delete": { id: Id };

  "relationship.add": { relationship: WithDefaults<Relationship, "id" | "kind" | "from" | "to"> };
  "relationship.update": {
    id: Id;
    set: Partial<
      Pick<
        Relationship,
        | "kind"
        | "from_optional"
        | "to_optional"
        | "on_delete"
        | "on_update"
        | "name"
        | "color"
        | "comment"
      >
    >;
  };
  "relationship.swap": { id: Id };
  "relationship.delete": { id: Id };

  "group.add": { group: WithDefaults<Group, "id" | "name">; member_ids: Id[] };
  "group.update": { id: Id; set: Partial<Omit<Group, "id">> };
  "group.delete": { id: Id; members: "keep_members" | "delete_members" };
  "group.set_members": { id: Id; member_ids: Id[] };
  /** Moves a group to another place in the list of groups (the Tables list's order, GR-10). */
  "group.move": { id: Id; index: number };

  "note.add": { note: WithDefaults<Note, "id">; position?: Position };
  "note.update": { id: Id; set: Partial<Omit<Note, "id">> };
  "note.delete": { id: Id };

  "records.set": { table_id: Id; records: Records | null };
  "records.update_cells": {
    table_id: Id;
    cells: { row: number; column_id: Id; value: RecordValue }[];
  };

  "layout.move": { moves: { id: Id; x: number; y: number }[] };
  "layout.resize": { id: Id; width: number; height?: number };
  "layout.collapse": { ids: Id[]; collapsed: boolean };
  /**
   * Sets a relationship line's bend point (RL-09.2) and removes its route, or with null puts the
   * line back on its automatic route (removes both).
   */
  "layout.bend": { id: Id; bend: { dx: number; dy: number } | null };
  /**
   * Shapes a relationship line by hand (RL-12) and removes its bend, or with null puts the line
   * back on its automatic route (removes both).
   */
  "layout.route": { id: Id; route: RelationshipRoute | null };
  /** Reverses the way a selected line's dashes flow (RL-04.2), or puts them back with false. */
  "layout.flow": { id: Id; reversed: boolean };
  /** Locks tables in place (TB-14), or unlocks them with false. */
  "layout.lock": { ids: Id[]; locked: boolean };

  "objects.delete": { ids: Id[] };
  "objects.recolor": { ids: Id[]; color: string | null };
  /**
   * Recreates a clipboard payload at a position. With `name_copies`, every pasted table is named
   * as a copy (`users_copy`, `users_copy_2`) even when its own name is free, as the design
   * preview's paste does (SE-03.1, owner 2026-12-02); without it a free name is kept (imports).
   */
  "objects.paste": { json: string; position: Position; name_copies?: boolean };
};

export type OperationType = keyof OperationMap;

export type Operation = {
  [Type in OperationType]: { op: Type } & OperationMap[Type];
}[OperationType];

/** Every operation name, in the order of the table in 09-core-interface.md. */
export const operationTypes = [
  "diagram.update",
  "settings.update",
  "dialect.change",
  "schema.add",
  "schema.update",
  "schema.delete",
  "enum.add",
  "enum.update",
  "enum.delete",
  "table.add",
  "table.update",
  "table.delete",
  "table.duplicate",
  "column.add",
  "column.update",
  "column.delete",
  "column.move",
  "index.add",
  "index.update",
  "index.delete",
  "index.move",
  "check.add",
  "check.update",
  "check.delete",
  "relationship.add",
  "relationship.update",
  "relationship.swap",
  "relationship.delete",
  "group.add",
  "group.update",
  "group.delete",
  "group.set_members",
  "group.move",
  "note.add",
  "note.update",
  "note.delete",
  "records.set",
  "records.update_cells",
  "layout.move",
  "layout.resize",
  "layout.collapse",
  "layout.bend",
  "layout.route",
  "layout.flow",
  "layout.lock",
  "objects.delete",
  "objects.recolor",
  "objects.paste",
] as const;

// Compile-time proof that the list and the map name the same operations.
export const operationListIsExact: Exact<(typeof operationTypes)[number], OperationType> = true;

/** Column types reused by callers building ops. */
export type { ColumnType };
