// The cast at the end of a default (`'pending'::order_status`) follows its enum's new name. Only
// that cast is rewritten, as databases write it; a cast deeper in the expression is a person's text
// and is kept. The Rust core does the same (crates/dbtablesketch-core/src/operations/enum_casts.rs).
import type { Column, Enum, Id, Schema } from "@dbtablesketch/core-protocol";

import { postgresqlDialect } from "../export/sql/postgresql-dialect";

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

/** The expression with the enum's new name in the cast at its end, or as it was without one. */
export function defaultWithRenamedEnum(
  expression: string,
  before: EnumTypeName,
  after: EnumTypeName,
): string {
  if (before.name === after.name && before.schemaName === after.schemaName) {
    return expression;
  }
  const cast = castAtEnd.exec(expression)?.groups;
  if (!cast || readName(cast.name!) !== before.name) {
    return expression;
  }
  const writtenSchema = cast.schema === undefined ? null : readName(cast.schema);
  if (writtenSchema !== null && writtenSchema !== (before.schemaName ?? defaultSchemaName)) {
    return expression;
  }
  const schemaName = newSchemaName(writtenSchema, before, after);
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
