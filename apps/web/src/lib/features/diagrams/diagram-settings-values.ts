// What the real editor's Diagram settings dialog (DM-05) shows and writes: the document's name,
// description and settings as the shared dialog's values, the dialect's types for its Default
// column type picker, and the changes Apply sends through the core (only the fields that changed).
import type { ColumnType, Operation, Settings, TypeCatalog } from "@dbtablesketch/core-protocol";

import type {
  DiagramSettingsColumnType,
  DiagramSettingsValues,
} from "#lib/features/canvas-ui/diagram-settings.ts";
import { tableColorName, tableColors } from "#lib/features/canvas/table-colors.ts";
import { defaultParamText } from "#lib/features/tables-panel/column-type-text.ts";

export type SettingsChanges = Extract<Operation, { op: "settings.update" }>["set"];

/** The document fields the dialog reads. */
export type DiagramSettingsSource = { name: string; description: string; settings: Settings };

/** What Apply changes: the name and description when they changed, and the changed settings. */
export type DiagramSettingsChanges = {
  name?: string;
  description?: string;
  settings: SettingsChanges;
};

/**
 * The dialog's values from the document. A stored color outside the palette reads as Auto in the
 * form; it is written back only when someone picks a color, since Apply sends changed fields only.
 */
export function settingsValuesOf(
  diagram: DiagramSettingsSource,
  columnTypeTextOf: (columnType: ColumnType) => string,
): DiagramSettingsValues {
  const { settings } = diagram;
  return {
    name: diagram.name,
    description: diagram.description,
    relationshipStyle: settings.relationship_style,
    defaultTableColor:
      settings.default_table_color === "auto"
        ? "auto"
        : (tableColorName(settings.default_table_color) ?? "auto"),
    defaultColumnType: columnTypeTextOf(settings.default_column_type),
    areCommentsCollapsed: settings.comments_collapsed,
    codeRelationships: settings.code_relationships,
    autosaveSeconds: settings.autosave_seconds,
  };
}

/**
 * The changes between the values the dialog opened with and the ones Apply hands over: the name
 * trimmed, the color as `"auto"` or its palette hex, the type read by `parseType` (a name the
 * catalog does not know stays a custom type), and autosave only on the server (DM-05.6).
 */
export function settingsChangesOf(
  before: DiagramSettingsValues,
  after: DiagramSettingsValues,
  parseType: (typeText: string) => ColumnType | null,
  isOnServer: boolean,
): DiagramSettingsChanges {
  const changes: DiagramSettingsChanges = { settings: {} };
  const trimmedName = after.name.trim();
  if (trimmedName !== "" && trimmedName !== before.name) {
    changes.name = trimmedName;
  }
  if (after.description !== before.description) {
    changes.description = after.description;
  }
  if (after.relationshipStyle !== before.relationshipStyle) {
    changes.settings.relationship_style = after.relationshipStyle;
  }
  if (after.defaultTableColor !== before.defaultTableColor) {
    changes.settings.default_table_color =
      after.defaultTableColor === "auto"
        ? "auto"
        : (tableColors.find((color) => color.name === after.defaultTableColor)?.hex ?? "auto");
  }
  if (after.defaultColumnType.trim() !== before.defaultColumnType.trim()) {
    const columnType = parseType(after.defaultColumnType);
    if (columnType) {
      changes.settings.default_column_type = columnType;
    }
  }
  if (after.areCommentsCollapsed !== before.areCommentsCollapsed) {
    changes.settings.comments_collapsed = after.areCommentsCollapsed;
  }
  if (after.codeRelationships !== before.codeRelationships) {
    changes.settings.code_relationships = after.codeRelationships;
  }
  if (isOnServer && after.autosaveSeconds !== before.autosaveSeconds) {
    changes.settings.autosave_seconds = after.autosaveSeconds;
  }
  return changes;
}

/** The operations for one Apply: `diagram.update` and `settings.update`, each only when needed. */
export function settingsOperationsOf(changes: DiagramSettingsChanges): Operation[] {
  const operations: Operation[] = [];
  const diagramChanges: { name?: string; description?: string } = {};
  if (changes.name !== undefined) {
    diagramChanges.name = changes.name;
  }
  if (changes.description !== undefined) {
    diagramChanges.description = changes.description;
  }
  if (Object.keys(diagramChanges).length > 0) {
    operations.push({ op: "diagram.update", set: diagramChanges });
  }
  if (Object.keys(changes.settings).length > 0) {
    operations.push({ op: "settings.update", set: changes.settings });
  }
  return operations;
}

/**
 * The dialect's types for the Default column type picker: default params without parentheses, the
 * param names and words when the type has params (DM-05.4), whether a precision may be 0, which it
 * may for a date or time (`datetime2(0)`, no digits after the seconds), and `takesValues` for enum and set types.
 */
export function settingsColumnTypesOf(catalog: TypeCatalog | null): DiagramSettingsColumnType[] {
  return (catalog?.types ?? []).map((catalogType) => {
    const columnType: DiagramSettingsColumnType = { name: catalogType.name };
    const defaultParams = defaultParamText(catalogType).replace(/^\((.*)\)$/s, "$1");
    if (defaultParams !== "") {
      columnType.defaultParams = defaultParams;
    }
    if (catalogType.params.length > 0) {
      columnType.paramNames = catalogType.params.map((param) => param.name);
    }
    if (catalogType.params.some((param) => (param.words ?? []).length > 0)) {
      columnType.paramWords = catalogType.params.map((param) => param.words ?? []);
    }
    if (
      catalogType.family === "date_time" &&
      catalogType.params.some((param) => param.name === "precision")
    ) {
      columnType.takesZeroPrecision = true;
    }
    if (catalogType.supports.includes("values")) {
      columnType.takesValues = true;
    }
    return columnType;
  });
}
