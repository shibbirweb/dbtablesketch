// One model of a Laravel Blueprint draft while it is written (EX-04): the parts of the exporter add
// their keys, relationships and indexes to it, and what they had to leave out.
import type { Id, Table } from "@dbtablesketch/core-protocol";

import type { DraftEntry } from "./blueprint-columns";
import type { DraftModel } from "./model-names";

/** An entry under `indexes:`, `unique: room, number`. */
export type DraftIndex = { word: string; columnNames: string[] };

export type DraftTable = {
  table: Table;
  model: DraftModel;
  /** The names of the columns in the draft. */
  columnNames: ReadonlyMap<Id, string>;
  entries: DraftEntry[];
  /** The entries under `relationships:`, by the word of their kind. */
  relationships: Record<"belongsTo" | "hasOne" | "hasMany", string[]>;
  indexes: DraftIndex[];
  /** What the draft says otherwise than the diagram or not at all, a text each. */
  omissions: string[];
};

/** The entry of a column, unless the draft leaves it to `timestamps`. */
export function entryOf(draft: DraftTable, columnName: string): DraftEntry | undefined {
  return draft.entries.find(({ key }) => key === columnName);
}

/** The definition of a column, empty when it has none of its own. */
export function definitionOf(draft: DraftTable, columnName: string): string {
  return entryOf(draft, columnName)?.definition || "";
}
