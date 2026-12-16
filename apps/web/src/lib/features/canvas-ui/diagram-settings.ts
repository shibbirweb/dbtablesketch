// What the Diagram settings dialog (DM-05) shows and changes, shared by the design preview and
// the real editor: the values as the diagram holds them, the types the Default column type
// picker offers, and the small helpers the dialog's form needs.
import type { RelationshipStyle } from "@dbtablesketch/core-protocol";

import type { TableColorName } from "#lib/features/canvas/table-colors.ts";

export type DiagramSettingsValues = {
  name: string;
  description: string;
  relationshipStyle: RelationshipStyle;
  /** `"auto"` gives each new table the next of the 12 colors in turn (TB-04.3). */
  defaultTableColor: "auto" | TableColorName;
  /** As people type it: `bigint`, `varchar(100)`, `decimal(10,2)`. */
  defaultColumnType: string;
  areCommentsCollapsed: boolean;
  /** Server mode only (DM-05.6): the interval in seconds, or null when autosave is off. */
  autosaveSeconds: number | null;
};

/** A type the Default column type picker offers; `defaultParams` when the type takes params. */
export type DiagramSettingsColumnType = { name: string; defaultParams?: string };

export type ColumnTypeTextParts = { typeName: string; params: string };

/** `decimal(10, 2)` to `decimal` and `10, 2`; a type without parentheses has empty params. */
export function columnTypeTextParts(typeText: string): ColumnTypeTextParts {
  const match = /^\s*(.*?)\s*(?:\((.*)\))?\s*$/s.exec(typeText);
  return { typeName: (match?.[1] ?? "").trim(), params: (match?.[2] ?? "").trim() };
}

/** A type name and its params as one type text: `varchar` and `100` to `varchar(100)`. */
export function columnTypeText(typeName: string, params: string): string {
  const trimmedParams = params.trim();
  return trimmedParams === "" ? typeName.trim() : `${typeName.trim()}(${trimmedParams})`;
}

/** Whether two sets of values are the same, so Apply has nothing to change. */
export function areSettingsValuesEqual(
  first: DiagramSettingsValues,
  second: DiagramSettingsValues,
): boolean {
  return (
    first.name === second.name &&
    first.description === second.description &&
    first.relationshipStyle === second.relationshipStyle &&
    first.defaultTableColor === second.defaultTableColor &&
    first.defaultColumnType === second.defaultColumnType &&
    first.areCommentsCollapsed === second.areCommentsCollapsed &&
    first.autosaveSeconds === second.autosaveSeconds
  );
}
