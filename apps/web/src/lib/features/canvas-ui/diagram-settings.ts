// What the Diagram settings dialog (DM-05) shows and changes, shared by the design preview and
// the real editor: the values as the diagram holds them, the types the Default column type
// picker offers, and the small helpers the dialog's form needs.
import type { CodeRelationships, RelationshipStyle } from "@dbtablesketch/core-protocol";

import type { TableColorName } from "#lib/features/canvas/table-colors.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import type { DiagramVisibility } from "#lib/storage/server-storage.ts";

export type DiagramSettingsValues = {
  name: string;
  description: string;
  relationshipStyle: RelationshipStyle;
  /** `"auto"` gives each new table the next of the 12 colors in turn (TB-04.3). */
  defaultTableColor: "auto" | TableColorName;
  /** As people type it: `bigint`, `varchar(100)`, `decimal(10,2)`. */
  defaultColumnType: string;
  areCommentsCollapsed: boolean;
  /** Where code mode writes a relationship (CM-13). */
  codeRelationships: CodeRelationships;
  /** Server mode only (DM-05.6): the interval in seconds, or null when autosave is off. */
  autosaveSeconds: number | null;
  /**
   * Who can look at the diagram (SH-02.5), kept beside the document and not in it; left out where
   * the diagram cannot be shared.
   */
  visibility?: DiagramVisibility;
};

/**
 * A type the Default column type picker offers; `defaultParams` when the type takes params,
 * `paramNames` the catalog's param names in order, `paramWords` the words each param takes in place
 * of a number (`max`), `takesZeroPrecision` when a precision may be 0 (`datetime2(0)`) and
 * `takesValues` for enum and set types.
 */
export type DiagramSettingsColumnType = {
  name: string;
  defaultParams?: string;
  paramNames?: string[];
  paramWords?: string[][];
  takesZeroPrecision?: boolean;
  takesValues?: boolean;
};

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

/**
 * The type's param names: the catalog's when given, else read from its default params (the design
 * preview's list): one gives `length`, two give `precision` and `scale`.
 */
export function paramNamesOf(columnType: DiagramSettingsColumnType): string[] {
  if (columnType.paramNames) {
    return columnType.paramNames;
  }
  const defaultParams = (columnType.defaultParams ?? "").trim();
  if (defaultParams === "") {
    return [];
  }
  return defaultParams.split(",").length === 1 ? ["length"] : ["precision", "scale"];
}

/** Whether the dialog shows the params field for a type: it takes params, with or without defaults. */
export function takesParams(columnType: DiagramSettingsColumnType | undefined): boolean {
  return columnType !== undefined && paramNamesOf(columnType).length > 0;
}

const wholeNumberPattern = /^\d+$/;

/**
 * Why the params do not fit the type (DM-05.4, decision D4), or null when they do: no more params
 * than the type has; a length or precision is a whole number of 1 or more, or a word the type takes
 * there (`max`); a date or time's precision may be 0; a scale is a whole number from 0 up to the
 * precision. A custom type and an enum or set type are not checked.
 */
export function columnTypeParamsProblem(
  columnType: DiagramSettingsColumnType | undefined,
  paramsText: string,
): string | null {
  if (columnType === undefined || columnType.takesValues || paramsText.trim() === "") {
    return null;
  }
  const labels = messages.diagramSettings;
  const params = paramsText.split(",").map((param) => param.trim());
  const paramNames = paramNamesOf(columnType);
  if (params.length > paramNames.length) {
    return paramNames.length === 0
      ? labels.typeTakesNoParams(columnType.name)
      : labels.typeTakesAtMostParams(columnType.name, paramNames.length);
  }
  for (const [index, param] of params.entries()) {
    const paramName = paramNames[index];
    const words = columnType.paramWords?.[index] ?? [];
    if (words.includes(param.toLowerCase())) {
      continue;
    }
    const isWholeNumber = wholeNumberPattern.test(param);
    if (paramName === "scale") {
      const precision = Number(params[0]);
      if (!isWholeNumber || Number(param) > precision) {
        return labels.scaleMustFitPrecision;
      }
    } else if (paramName === "precision") {
      if (!isWholeNumber || (Number(param) === 0 && !columnType.takesZeroPrecision)) {
        return columnType.takesZeroPrecision
          ? editorMessages.settingsTypeParams.precisionFromZero
          : labels.precisionMustBeWholeNumber;
      }
    } else if (!isWholeNumber || Number(param) === 0) {
      return words.length > 0
        ? editorMessages.settingsTypeParams.lengthOrWord(words.join(" or "))
        : labels.lengthMustBeWholeNumber;
    }
  }
  return null;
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
    first.codeRelationships === second.codeRelationships &&
    first.autosaveSeconds === second.autosaveSeconds &&
    first.visibility === second.visibility
  );
}
