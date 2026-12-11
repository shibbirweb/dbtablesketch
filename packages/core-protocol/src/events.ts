// Events the core pushes to the UI (09-core-interface.md, Events and Code mode).
import type { Exact } from "./exact";
import type { Id } from "./model";
import type { IndexEntry, RenderData } from "./render";
import type { TextChange } from "./requests";

/** The key column an unlinked `<name>_id` column most likely points at (EX-12.4). */
export type SuggestedLink = { table_id: Id; column_id: Id };

export type Issue = {
  code: string;
  message: string;
  object_ids: Id[];
  /** Set only on `id_column_without_relationship`: the column the "Link to" fix links it to. */
  suggested_link?: SuggestedLink;
};
export type IssueList = { errors: Issue[]; warnings: Issue[] };

export type EventMap = {
  changed: {
    revision: number;
    /** Every object the change touched, visible or not, so side panels can refresh. */
    ids: Id[];
    /** Render data of changed objects in the view rectangle. */
    upserted: RenderData[];
    index: IndexEntry[];
    removed: Id[];
    schema_changed: boolean;
    /** Present when `schema_changed`. */
    counts?: { tables: number; columns: number; relationships: number };
  };
  history: {
    can_undo: boolean;
    can_redo: boolean;
    undo_label: string | null;
    redo_label: string | null;
  };
  issues: IssueList;
  dirty: { dirty: boolean; since_revision: number };
  progress: { job_id: string; label: string; done: number; total: number };
  log: { level: "debug" | "info" | "warn" | "error"; message: string };
  // Code mode (Phase 2)
  "dbml.edits": { changes: TextChange[]; revision: number };
  "dbml.diagnostics": { errors: { from: number; to: number; message: string }[] };
};

export type EventType = keyof EventMap;
export type EventPayload<Type extends EventType> = EventMap[Type];

/** Every event name, in the order of 09-core-interface.md. */
export const eventTypes = [
  "changed",
  "history",
  "issues",
  "dirty",
  "progress",
  "log",
  "dbml.edits",
  "dbml.diagnostics",
] as const;

export const eventListIsExact: Exact<(typeof eventTypes)[number], EventType> = true;
