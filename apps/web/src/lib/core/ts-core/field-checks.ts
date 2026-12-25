// Checks for the values operations bring, so a batch can never put something into the document
// that the file format refuses (06-data-model.md). Each object kind lists its editable fields
// and the check for each; `applyFieldChanges` uses the list for every `*.update` operation.
import type { Settings } from "@dbtablesketch/core-protocol";

import type { ChangeRecorder } from "./change-recorder";
import { CoreFailure } from "./core-failure";

export type FieldCheck = (value: unknown) => boolean;
export type FieldChecks = Record<string, FieldCheck>;

export const dialects = ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"] as const;
const referentialActions = ["cascade", "restrict", "set_null", "set_default", "no_action"];
const relationshipKinds = ["many_to_one", "one_to_one", "many_to_many"];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export const isText: FieldCheck = (value) => typeof value === "string";
export const isNonEmptyText: FieldCheck = (value) => typeof value === "string" && value.length > 0;
/** Text that is not empty after trimming spaces (DM-08.3: a diagram needs a name). */
export const isNonBlankText: FieldCheck = (value) =>
  typeof value === "string" && value.trim().length > 0;
export const isBoolean: FieldCheck = (value) => typeof value === "boolean";
export const isFiniteNumber: FieldCheck = (value) =>
  typeof value === "number" && Number.isFinite(value);
export const isWholeNumber: FieldCheck = (value) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

export function orNull(check: FieldCheck): FieldCheck {
  return (value) => value === null || check(value);
}

export function oneOf(choices: readonly unknown[]): FieldCheck {
  return (value) => choices.includes(value);
}

export function listOf(check: FieldCheck): FieldCheck {
  return (value) => Array.isArray(value) && value.every(check);
}

export const isColor: FieldCheck = (value) =>
  typeof value === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value);

export const isDialect = oneOf(dialects);

export const isColumnType: FieldCheck = (value) => {
  if (!isRecord(value) || !isWholeNumber(value.array_dims)) {
    return false;
  }
  if ("enum_id" in value) {
    return Object.keys(value).length === 2 && isNonEmptyText(value.enum_id);
  }
  const allowedKeys = ["name", "params", "array_dims", "values"];
  return (
    Object.keys(value).every((key) => allowedKeys.includes(key)) &&
    isNonEmptyText(value.name) &&
    Array.isArray(value.params) &&
    value.params.every((param) => isFiniteNumber(param) || isText(param)) &&
    (value.values === undefined || listOf(isText)(value.values))
  );
};

export const isDefault: FieldCheck = (value) => {
  if (!isRecord(value)) {
    return false;
  }
  switch (value.kind) {
    case "null":
      return Object.keys(value).length === 1;
    case "string":
    case "expression":
      return Object.keys(value).length === 2 && isText(value.value);
    case "number":
      return Object.keys(value).length === 2 && isFiniteNumber(value.value);
    case "boolean":
      return Object.keys(value).length === 2 && isBoolean(value.value);
    default:
      return false;
  }
};

export const isCheck: FieldCheck = (value) =>
  isRecord(value) &&
  Object.keys(value).length === 3 &&
  isNonEmptyText(value.id) &&
  orNull(isText)(value.name) &&
  isNonEmptyText(value.expression);

export const isIdentity: FieldCheck = (value) =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  isFiniteNumber(value.seed) &&
  isFiniteNumber(value.increment);

/** A column part (with an optional MySQL prefix length of 1 or more) or an expression part. */
const isIndexPart: FieldCheck = (value) => {
  if (!isRecord(value) || !oneOf(["asc", "desc"])(value.order)) {
    return false;
  }
  const keyCount = Object.keys(value).length;
  if (isText(value.expression)) {
    return keyCount === 2;
  }
  if (!isNonEmptyText(value.column_id)) {
    return false;
  }
  if (value.length === undefined) {
    return keyCount === 2;
  }
  return keyCount === 3 && isWholeNumber(value.length) && (value.length as number) >= 1;
};

export const isIndex: FieldCheck = (value) =>
  isRecord(value) &&
  Object.keys(value).length === 6 &&
  isNonEmptyText(value.id) &&
  orNull(isText)(value.name) &&
  oneOf(["index", "unique", "primary"])(value.kind) &&
  orNull(isText)(value.method) &&
  Array.isArray(value.parts) &&
  value.parts.length > 0 &&
  value.parts.every(isIndexPart) &&
  isText(value.comment);

const isRecordValue: FieldCheck = (value) =>
  value === null ||
  isText(value) ||
  isFiniteNumber(value) ||
  isBoolean(value) ||
  (isRecord(value) && Object.keys(value).length === 1 && isText(value.expression));

export const isRecords: FieldCheck = (value) =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  listOf(isNonEmptyText)(value.columns) &&
  listOf(listOf(isRecordValue))(value.rows);

export const diagramFieldChecks: FieldChecks = {
  name: isNonBlankText,
  description: isText,
};

export const settingsFieldChecks: Record<keyof Settings, FieldCheck> = {
  default_table_color: (value) => value === "auto" || isColor(value),
  default_column_type: isColumnType,
  comments_collapsed: isBoolean,
  autosave_seconds: orNull(isWholeNumber),
  relationship_style: oneOf(["labels", "crows_foot"]),
  code_relationships: oneOf(["separate", "in_column"]),
};

export const tableFieldChecks: FieldChecks = {
  name: isText,
  comment: isText,
  color: orNull(isColor),
  alias: orNull(isText),
  schema_id: orNull(isNonEmptyText),
};

export const columnFieldChecks: FieldChecks = {
  name: isText,
  type: isColumnType,
  nullable: isBoolean,
  primary_key: isBoolean,
  unique: isBoolean,
  auto_increment: isBoolean,
  identity: orNull(isIdentity),
  unsigned: isBoolean,
  default: orNull(isDefault),
  checks: listOf(isCheck),
  comment: isText,
};

export const relationshipFieldChecks: FieldChecks = {
  kind: oneOf(relationshipKinds),
  from_optional: isBoolean,
  to_optional: isBoolean,
  on_delete: orNull(oneOf(referentialActions)),
  on_update: orNull(oneOf(referentialActions)),
  name: orNull(isText),
  color: orNull(isColor),
  comment: isText,
};

export const schemaFieldChecks: FieldChecks = {
  name: isNonEmptyText,
  comment: isText,
};

const isEnumValue: FieldCheck = (value) =>
  isRecord(value) &&
  Object.keys(value).length === 2 &&
  isNonEmptyText(value.name) &&
  isText(value.comment);

export const enumFieldChecks: FieldChecks = {
  name: isNonEmptyText,
  schema_id: orNull(isNonEmptyText),
  values: listOf(isEnumValue),
  comment: isText,
};

export const indexFieldChecks: FieldChecks = {
  name: orNull(isText),
  kind: oneOf(["index", "unique", "primary"]),
  method: orNull(isText),
  parts: (value) => Array.isArray(value) && value.length > 0 && value.every(isIndexPart),
  comment: isText,
};

/**
 * A file with an empty expression does not open, so there is none in a diagram; one of blanks is an
 * issue (CO-20.7).
 */
export const checkFieldChecks: FieldChecks = {
  name: orNull(isText),
  expression: isNonEmptyText,
};

export const groupFieldChecks: FieldChecks = {
  name: isText,
  color: orNull(isColor),
  comment: isText,
};

export const noteFieldChecks: FieldChecks = {
  name: orNull(isText),
  content: isText,
  color: isNonEmptyText,
  font_size: oneOf(["s", "m", "l", "xl"]),
  group_id: orNull(isNonEmptyText),
};

/** Fails with `invalid_op` unless every field is known and its value passes its check. */
export function checkFields(
  fields: unknown,
  checks: FieldChecks,
  where: string,
): Record<string, unknown> {
  if (!isRecord(fields)) {
    throw new CoreFailure("invalid_op", `${where}: expected an object of fields`);
  }
  for (const [key, value] of Object.entries(fields)) {
    const check = checks[key];
    if (!check) {
      throw new CoreFailure("invalid_op", `${where}: ${key} is not a field that can be set`, {
        field: key,
      });
    }
    if (!check(value)) {
      throw new CoreFailure("invalid_op", `${where}: ${key} has an invalid value`, {
        field: key,
      });
    }
  }
  return fields;
}

/** Applies the fields of an update operation through the recorder, after checking them. */
export function applyFieldChanges<Target extends object>(
  target: Target,
  fields: unknown,
  checks: FieldChecks,
  recorder: ChangeRecorder,
  where: string,
): string[] {
  const checked = checkFields(fields, checks, where);
  for (const [key, value] of Object.entries(checked)) {
    recorder.setField(target, key as keyof Target, structuredClone(value) as Target[keyof Target]);
  }
  return Object.keys(checked);
}

export function requireField<Value>(
  operation: Record<string, unknown>,
  key: string,
  check: FieldCheck,
): Value {
  const value = operation[key];
  if (!check(value)) {
    throw new CoreFailure("invalid_op", `${String(operation.op)}: ${key} is missing or invalid`, {
      field: key,
    });
  }
  return value as Value;
}
