// The cast at the end of a default (`'pending'::order_status`) follows its enum's new name, and goes
// when the enum becomes values on the column. Only that cast is read, as databases write it; a cast
// deeper in the expression is a person's text and is kept. The Rust core does the same (crates/dbtablesketch-core/src/operations/enum_casts.rs).
import type { Column, Default, Enum, Id, Schema } from "@dbtablesketch/core-protocol";

import { postgresqlDialect } from "../export/sql/postgresql-dialect";
import type { OperationContext } from "./operation-context";

/** An enum's name with its schema's, null in the default schema. */
export type EnumTypeName = { schemaName: string | null; name: string };

/** The schema PostgreSQL gives objects without one. */
const defaultSchemaName = "public";

const writtenName = String.raw`"(?:[^"]|"")+"|[A-Za-z_\u{80}-\u{10ffff}][\w$\u{80}-\u{10ffff}]*`;
const blanks = String.raw`[ \t\r\n]*`;
const castAtEnd = new RegExp(
  `^(?<start>.*::${blanks})(?:(?<schema>${writtenName})${blanks}\\.${blanks})?(?<name>${writtenName})` +
    `(?<end>(?:${blanks}\\[[0-9]*\\])*${blanks})$`,
  "su",
);

/** The name a written one stands for: a quoted one as it is, a bare one in lower case. */
function readName(written: string): string {
  return written.startsWith('"')
    ? written.slice(1, -1).replaceAll('""', '"')
    : written.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
}

export function enumTypeName(
  namedEnum: Pick<Enum, "name" | "schema_id">,
  schemas: readonly Pick<Schema, "id" | "name">[],
): EnumTypeName {
  const namespace = schemas.find((candidate) => candidate.id === namedEnum.schema_id);
  return { schemaName: namespace?.name ?? null, name: namedEnum.name };
}

/** The schema to write before the new name, null for none. */
function newSchemaName(
  writtenSchema: string | null,
  before: EnumTypeName,
  after: EnumTypeName,
): string | null {
  if (writtenSchema === null) {
    // A bare name was the whole name of an enum without a schema, so it takes the new schema; an
    // enum with a schema was found on the search path and stays bare.
    return before.schemaName === null ? after.schemaName : null;
  }
  return after.schemaName ?? (before.schemaName === null ? defaultSchemaName : null);
}

type CastAtEnd = { start: string; writtenSchema: string | null; end: string };

/** The cast at the expression's end when it names this enum, or null. */
function castToEnum(expression: string, enumName: EnumTypeName): CastAtEnd | null {
  const cast = castAtEnd.exec(expression)?.groups;
  if (!cast || readName(cast.name!) !== enumName.name) {
    return null;
  }
  const writtenSchema = cast.schema === undefined ? null : readName(cast.schema);
  if (writtenSchema !== null && writtenSchema !== (enumName.schemaName ?? defaultSchemaName)) {
    return null;
  }
  return { start: cast.start!, writtenSchema, end: cast.end! };
}

/** The expression with the enum's new name in the cast at its end, or as it was without one. */
export function defaultWithRenamedEnum(
  expression: string,
  before: EnumTypeName,
  after: EnumTypeName,
): string {
  if (before.name === after.name && before.schemaName === after.schemaName) {
    return expression;
  }
  const cast = castToEnum(expression, before);
  if (!cast) {
    return expression;
  }
  const schemaName = newSchemaName(cast.writtenSchema, before, after);
  const prefix = schemaName === null ? "" : `${postgresqlDialect.quoteName(schemaName)}.`;
  return `${cast.start}${prefix}${postgresqlDialect.quoteName(after.name)}${cast.end}`;
}

/** The column's default after its enum's new name; the same object when nothing changes. */
export function columnDefaultWithRenamedEnum(
  columnDefault: Column["default"],
  before: EnumTypeName,
  after: EnumTypeName,
): Column["default"] {
  if (columnDefault?.kind !== "expression") {
    return columnDefault;
  }
  const value = defaultWithRenamedEnum(columnDefault.value, before, after);
  return value === columnDefault.value ? columnDefault : { ...columnDefault, value };
}

/** Whether a column's type is this named enum. */
export function usesEnum(column: Column, enumId: Id): boolean {
  return "enum_id" in column.type && column.type.enum_id === enumId;
}

/** Writes the enum's new name in the defaults of the columns that use it. */
export function renameEnumInDefaults(
  { document, recorder, change }: OperationContext,
  enumId: Id,
  before: EnumTypeName,
  after: EnumTypeName,
): void {
  for (const table of document.schema.tables) {
    for (const column of table.columns) {
      if (!usesEnum(column, enumId)) {
        continue;
      }
      const newDefault = columnDefaultWithRenamedEnum(column.default, before, after);
      if (newDefault !== column.default) {
        recorder.setField(column, "default", newDefault);
        change.touch(table.id);
      }
    }
  }
}

/** One text in single quotes and the `::` of its cast. */
const onlyText = /^[ \t\r\n]*'(?<text>(?:[^']|'')*)'[ \t\r\n]*::[ \t\r\n]*$/u;

/**
 * A default whose enum goes: a text with only the enum's cast becomes the plain text. Any other
 * expression that ends with the cast (an array's too) is kept, and `keepsCast` says so.
 */
export function defaultWithoutEnum(
  columnDefault: Default | null,
  enumName: EnumTypeName,
): { newDefault: Default | null; keepsCast: boolean } {
  const cast =
    columnDefault?.kind === "expression" ? castToEnum(columnDefault.value, enumName) : null;
  if (!cast) {
    return { newDefault: columnDefault, keepsCast: false };
  }
  const text = cast.end.includes("[") ? undefined : onlyText.exec(cast.start)?.groups?.text;
  return text === undefined
    ? { newDefault: columnDefault, keepsCast: true }
    : { newDefault: { kind: "string", value: text.replaceAll("''", "'") }, keepsCast: false };
}
