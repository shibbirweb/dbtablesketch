// Reads one column definition of `CREATE TABLE` or `ALTER TABLE ... ADD COLUMN` (IM-05.1): the
// type with its params, arrays and enum values, then nullability, the default with its kind,
// inline keys, `AUTO_INCREMENT`, identity and serial columns, comments, checks and references.
import type { Column, Default, ReferentialAction } from "@dbtablesketch/core-protocol";

import { quotePostgresqlTypeName } from "../../postgresql-names";
import type {
  ImportedTable,
  SqlSchemaBuilder,
  WrittenColumnType,
  WrittenForeignKey,
} from "./sql-schema-builder";
import { isDefaultSchema, readsDoubleQuotedStrings, type Token } from "./sql-statements";
import {
  acceptSqlserverColumnOption,
  endsSqlserverDefault,
  readSqlserverColumnType,
  readSqlserverComputedType,
} from "./sqlserver-columns";
import { splitAtCommas, type TokenReader } from "./token-reader";

/** Words that may follow a type's first word and belong to its name. */
const typeNameContinuations: Record<string, readonly string[]> = {
  double: ["PRECISION"],
  character: ["VARYING"],
  char: ["VARYING"],
  national: ["CHARACTER", "CHAR", "VARCHAR"],
  nchar: ["VARYING"],
  bit: ["VARYING"],
  long: ["VARCHAR", "VARBINARY"],
};

/** Spellings that mean the same type, written the short way (06-data-model.md, Type catalog). */
const typeAliases: Record<string, string> = {
  "character varying": "varchar",
  "char varying": "varchar",
  "national character varying": "varchar",
  "national char varying": "varchar",
  "national varchar": "varchar",
  "nchar varying": "varchar",
  "national character": "char",
  "national char": "char",
  character: "char",
  "bit varying": "varbit",
  "timestamp without time zone": "timestamp",
  "timestamp with time zone": "timestamptz",
  "time without time zone": "time",
  "time with time zone": "timetz",
};

/** PostgreSQL serial types: an integer type that counts up by itself. */
const serialTypes: Record<string, string> = {
  smallserial: "smallint",
  serial2: "smallint",
  serial: "integer",
  serial4: "integer",
  bigserial: "bigint",
  serial8: "bigint",
};

export const numericTypes = new Set([
  "tinyint",
  "smallint",
  "mediumint",
  "int",
  "integer",
  "bigint",
  "int2",
  "int4",
  "int8",
  "decimal",
  "dec",
  "numeric",
  "fixed",
  "float",
  "float4",
  "float8",
  "double",
  "double precision",
  "real",
]);

const referentialActions: [string[], ReferentialAction][] = [
  [["CASCADE"], "cascade"],
  [["RESTRICT"], "restrict"],
  [["SET", "NULL"], "set_null"],
  [["SET", "DEFAULT"], "set_default"],
  [["NO", "ACTION"], "no_action"],
];

/** Keywords that end a `DEFAULT` expression in a column definition. */
const columnOptionWords = [
  "NOT",
  "NULL",
  "PRIMARY",
  "UNIQUE",
  "KEY",
  "AUTO_INCREMENT",
  "AUTOINCREMENT",
  "COMMENT",
  "COLLATE",
  "CHARACTER",
  "CHARSET",
  "REFERENCES",
  "CHECK",
  "CONSTRAINT",
  "GENERATED",
  "ON",
  "VISIBLE",
  "INVISIBLE",
  "COLUMN_FORMAT",
  "STORAGE",
  "SRID",
  "DEFAULT",
  "AS",
];

/** Words that start a SQLite column constraint, so the type's words end before them. */
const sqliteColumnConstraintWords = [
  "CONSTRAINT",
  "PRIMARY",
  "NOT",
  "NULL",
  "UNIQUE",
  "CHECK",
  "DEFAULT",
  "COLLATE",
  "REFERENCES",
  "GENERATED",
  "AS",
];

export type ColumnContext = { imported: ImportedTable; builder: SqlSchemaBuilder };

export type ReadColumnType = WrittenColumnType & {
  isSerial: boolean;
  unsigned: boolean;
  /** Whether the type itself says if the column takes null, as a type of SQL Server's can. */
  nullable?: boolean;
  /** Whether the column was written without a type, which only SQLite allows. */
  isUntyped?: boolean;
};

/**
 * Reads the type of a SQLite column: any run of words, then optional parameters. SQLite reads the
 * name by its affinity only, so it is kept as written, `unsigned` included.
 */
function readSqliteColumnType(reader: TokenReader): ReadColumnType | null {
  const words: string[] = [];
  while (reader.isName() && !reader.isAnyWord(sqliteColumnConstraintWords)) {
    words.push(reader.next()!.value.toLowerCase());
  }
  if (words.length === 0) {
    return null;
  }
  const params = splitAtCommas(reader.readParenthesized() ?? []).map((part) =>
    part.length === 1 && part[0]!.kind === "number" ? Number(part[0]!.value) : reader.textOf(part),
  );
  return {
    type: { name: words.join(" "), params, array_dims: 0 },
    enumName: null,
    isSerial: false,
    unsigned: false,
  };
}

/**
 * A part of a type's name as the diagram keeps it, right after the name is read: one in quotes that
 * PostgreSQL would read as another without them keeps them (#461). `distance` is how many tokens
 * back the part is.
 */
function keptTypeNamePart(reader: TokenReader, part: string, distance: number): string {
  return reader.flavor === "postgresql" && reader.isQuotedBefore(distance)
    ? quotePostgresqlTypeName(part)
    : part;
}

/** Reads the type of a column; null when the definition has none. */
export function readColumnType(reader: TokenReader): ReadColumnType | null {
  if (reader.flavor === "sqlite") {
    return readSqliteColumnType(reader);
  }
  const nameParts = reader.readNameParts();
  if (nameParts.length === 0) {
    return null;
  }
  const writtenName = nameParts[nameParts.length - 1]!;
  const schema = nameParts.length > 1 ? nameParts[nameParts.length - 2]! : null;
  const keptName = keptTypeNamePart(reader, writtenName, 1);
  const keptSchema = schema === null ? null : keptTypeNamePart(reader, schema, 3);
  // A name that keeps its quotes is no alias, no `serial` and no first word of a longer name.
  const words = [keptName === writtenName ? writtenName.toLowerCase() : keptName];
  const continuations = typeNameContinuations[words[0]!] ?? [];
  while (
    reader.isAnyWord(continuations) ||
    (words[0] === "national" && reader.isAnyWord(["VARYING"]))
  ) {
    words.push(reader.next()!.value.toLowerCase());
  }
  const params: (number | string)[] = [];
  let values: string[] | undefined;
  const inside = reader.readParenthesized();
  if (inside) {
    for (const part of splitAtCommas(inside)) {
      const token = part[0]!;
      if (token.kind === "number" && part.length === 1) {
        params.push(Number(token.value));
      } else if (token.kind === "string" || (token.kind === "quoted" && token.quote === '"')) {
        (values ??= []).push(token.value);
      } else {
        params.push(reader.textOf(part));
      }
    }
  }
  if (words[0] === "time" || words[0] === "timestamp") {
    for (const zone of [
      ["WITH", "TIME", "ZONE"],
      ["WITHOUT", "TIME", "ZONE"],
    ]) {
      if (reader.acceptWords(...zone)) {
        words.push(...zone.map((word) => word.toLowerCase()));
      }
    }
  }
  let arrayDimensions = 0;
  while (reader.isSymbol("[") || reader.isWord("ARRAY")) {
    // `text[]`, `int[3][3]` and the standard `int ARRAY[3]` are arrays.
    if (reader.acceptWords("ARRAY")) {
      if (reader.isSymbol("[")) {
        reader.skipOne();
      }
    } else {
      reader.skipOne();
    }
    arrayDimensions += 1;
  }
  let unsigned = false;
  while (reader.isAnyWord(["UNSIGNED", "SIGNED", "ZEROFILL"])) {
    unsigned ||= reader.next()!.value.toUpperCase() === "UNSIGNED";
  }
  const spelled = words.join(" ");
  let name = typeAliases[spelled] ?? spelled;
  const isSerial = name in serialTypes || (reader.flavor === "mysql" && name === "serial");
  if (isSerial) {
    name = reader.flavor === "mysql" ? "bigint" : serialTypes[name]!;
    unsigned ||= reader.flavor === "mysql";
  }
  const isEnumOrSet = values !== undefined && (name === "enum" || name === "set");
  const shownName =
    schema !== null && !isDefaultSchema(reader.flavor, schema) ? `${keptSchema}.${keptName}` : name;
  return {
    type: {
      name: shownName,
      params: isEnumOrSet ? [] : params,
      array_dims: arrayDimensions,
      ...(isEnumOrSet ? { values } : {}),
    },
    enumName: words.length === 1 && params.length === 0 ? { schema, name: writtenName } : null,
    isSerial,
    unsigned,
  };
}

/** Reads `ON DELETE ...` and `ON UPDATE ...` after `REFERENCES`, in either order. */
function readReferentialActions(reader: TokenReader): {
  onDelete: ReferentialAction | null;
  onUpdate: ReferentialAction | null;
} {
  let onDelete: ReferentialAction | null = null;
  let onUpdate: ReferentialAction | null = null;
  while (!reader.isAtEnd) {
    if (reader.acceptWords("MATCH")) {
      reader.next();
      continue;
    }
    if (reader.isWord("ON", "DELETE") || reader.isWord("ON", "UPDATE")) {
      reader.next();
      const event = reader.next()!.value.toUpperCase();
      const action =
        referentialActions.find(([words]) => reader.acceptWords(...words))?.[1] ?? null;
      if (event === "DELETE") {
        onDelete = action;
      } else {
        onUpdate = action;
      }
      continue;
    }
    if (reader.acceptWords("NOT", "DEFERRABLE") || reader.acceptWords("DEFERRABLE")) {
      continue;
    }
    if (reader.acceptWords("INITIALLY")) {
      reader.next();
      continue;
    }
    break;
  }
  return { onDelete, onUpdate };
}

/** Reads `REFERENCES table [(columns)] [MATCH ...] [ON DELETE ...] [ON UPDATE ...]`. */
export function readReferences(
  reader: TokenReader,
  fromColumns: string[],
  name: string | null,
  line: number,
): WrittenForeignKey | null {
  const toTable = reader.readQualifiedName();
  if (!toTable) {
    return null;
  }
  const columnTokens = reader.readParenthesized();
  const toColumns = columnTokens
    ? splitAtCommas(columnTokens).map((part) => reader.readerFor(part).readName() ?? "")
    : null;
  return { line, name, fromColumns, toTable, toColumns, ...readReferentialActions(reader) };
}

/** Reads a default expression and works out its kind (06-data-model.md, Default). */
export function readDefault(
  reader: TokenReader,
  typeName: string,
): { value: Default | null; countsUp: boolean } {
  // The first token is always the value (`DEFAULT NULL`); words after `::` belong to the cast.
  const tokens = reader.readExpression(
    (next) =>
      (next.isAnyWord(columnOptionWords) && !next.followsSymbol("::")) ||
      endsSqlserverDefault(next),
  );
  return defaultFrom(tokens, reader, typeName);
}

export function defaultFrom(
  written: Token[],
  reader: TokenReader,
  typeName: string,
): { value: Default | null; countsUp: boolean } {
  const tokens = withoutOuterParentheses(written);
  const castAt = tokens.findIndex((token) => token.kind === "symbol" && token.value === "::");
  const base = castAt === -1 ? tokens : tokens.slice(0, castAt);
  const first = base[0];
  if (!first) {
    return { value: null, countsUp: false };
  }
  if (first.kind === "word" && first.value.toLowerCase() === "nextval") {
    return { value: null, countsUp: true };
  }
  if (base.length === 1) {
    const literal = literalDefault(first, reader, typeName);
    if (literal) {
      return { value: literal, countsUp: false };
    }
  }
  if (
    base.length === 2 &&
    first.kind === "symbol" &&
    (first.value === "-" || first.value === "+")
  ) {
    const number = base[1]!;
    if (number.kind === "number" && !number.value.startsWith("0x")) {
      return {
        value: { kind: "number", value: Number(`${first.value}${number.value}`) },
        countsUp: false,
      };
    }
  }
  return { value: { kind: "expression", value: reader.textOf(tokens) }, countsUp: false };
}

function literalDefault(token: Token, reader: TokenReader, typeName: string): Default | null {
  const isString =
    (token.kind === "string" && !["b", "x", "$"].includes(token.quote)) ||
    (token.kind === "quoted" && token.quote === '"' && readsDoubleQuotedStrings(reader.flavor));
  if (isString) {
    // MySQL dumps quote numeric defaults (`DEFAULT '0'`); on a number column they are numbers.
    if (numericTypes.has(typeName) && /^-?\d+(\.\d+)?$/.test(token.value)) {
      return { kind: "number", value: Number(token.value) };
    }
    return { kind: "string", value: token.value };
  }
  if (token.kind === "number" && !token.value.toLowerCase().startsWith("0x")) {
    return { kind: "number", value: Number(token.value) };
  }
  if (token.kind === "word") {
    const word = token.value.toUpperCase();
    if (word === "NULL") {
      return { kind: "null" };
    }
    if (word === "TRUE" || word === "FALSE") {
      return { kind: "boolean", value: word === "TRUE" };
    }
  }
  return null;
}

/** The tokens without parentheses around all of them: `((length > 0))` is `length > 0`. */
export function withoutOuterParentheses(tokens: Token[]): Token[] {
  let inner = tokens;
  while (
    inner.length >= 2 &&
    inner[0]!.kind === "symbol" &&
    inner[0]!.value === "(" &&
    closingParenthesisOf(inner) === inner.length - 1
  ) {
    inner = inner.slice(1, -1);
  }
  return inner;
}

export function closingParenthesisOf(tokens: Token[]): number {
  let depth = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.kind === "symbol" && token.value === "(") {
      depth += 1;
    } else if (token.kind === "symbol" && token.value === ")") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

/** Reads the column options after the type; the column is changed in place. */
function readColumnOptions(
  reader: TokenReader,
  column: Column,
  typeName: string,
  context: ColumnContext,
): void {
  const { imported, builder } = context;
  let constraintName: string | null = null;
  while (!reader.isAtEnd) {
    const line = reader.line;
    if (reader.acceptWords("CONSTRAINT")) {
      constraintName = reader.readName();
      continue;
    }
    if (reader.flavor === "sqlserver" && reader.isWord("FOREIGN", "KEY", "REFERENCES")) {
      // The words before REFERENCES may be left out, so the name of the constraint stays.
      reader.acceptWords("FOREIGN", "KEY");
      continue;
    }
    if (acceptSqlserverColumnOption(reader, column)) {
      // Taken: an identity, or an option with nothing to keep.
    } else if (reader.acceptWords("NOT", "NULL")) {
      column.nullable = false;
    } else if (reader.acceptWords("NULL")) {
      column.nullable = true;
    } else if (reader.acceptWords("DEFAULT")) {
      const { value, countsUp } = readDefault(reader, typeName);
      column.default = value;
      column.auto_increment ||= countsUp;
    } else if (reader.acceptWords("PRIMARY", "KEY") || reader.acceptWords("KEY")) {
      column.primary_key = true;
      column.nullable = false;
      if (reader.flavor === "sqlite" && reader.isAnyWord(["ASC", "DESC"])) {
        reader.next();
      }
    } else if (reader.acceptWords("UNIQUE")) {
      reader.acceptWords("KEY");
      column.unique = true;
    } else if (reader.acceptWords("AUTO_INCREMENT") || reader.acceptWords("AUTOINCREMENT")) {
      column.auto_increment = true;
    } else if (reader.acceptWords("COMMENT")) {
      column.comment = reader.readString() ?? "";
    } else if (reader.acceptWords("COLLATE") || reader.acceptWords("CHARSET")) {
      reader.next();
    } else if (reader.acceptWords("CHARACTER", "SET")) {
      reader.next();
    } else if (reader.acceptWords("REFERENCES")) {
      const foreignKey = readReferences(reader, [column.name], constraintName, line);
      if (foreignKey) {
        imported.foreignKeys.push(foreignKey);
      }
    } else if (reader.acceptWords("CHECK")) {
      reader.acceptWords("NOT", "FOR", "REPLICATION");
      const written = reader.readParenthesized();
      const expression = written && reader.textOf(withoutOuterParentheses(written));
      if (expression) {
        column.checks.push({
          id: builder.makeId(),
          name: constraintName,
          expression,
        });
      }
      skipCheckOptions(reader);
    } else if (reader.acceptWords("GENERATED")) {
      readGenerated(reader, column, builder, line);
    } else if (reader.isWord("AS") && reader.peek(1)?.value === "(") {
      reader.next();
      warnComputed(reader, column, builder, line);
    } else if (
      acceptConflictClause(reader, builder, `Column ${imported.table.name}.${column.name}`)
    ) {
      // Taken and warned about.
    } else if (reader.isWord("ON", "UPDATE")) {
      reader.next();
      reader.next();
      const expression = reader.readUntil((next) => next.isAnyWord(columnOptionWords));
      builder.warn(
        line,
        `Column ${imported.table.name}.${column.name}: ON UPDATE ${reader.textOf(expression)} is not kept`,
      );
    } else if (reader.isAnyWord(["VISIBLE", "INVISIBLE", "ENFORCED"])) {
      reader.next();
    } else if (reader.isAnyWord(["COLUMN_FORMAT", "STORAGE", "SRID", "COMPRESSION"])) {
      reader.next();
      reader.next();
    } else {
      const unknown = reader.readUntil((next) => next.isAnyWord(columnOptionWords));
      const skipped = unknown.length > 0 ? unknown : [reader.next()!];
      builder.warn(
        line,
        `Column ${imported.table.name}.${column.name}: ${reader.textOf(skipped)} was not understood and is left out`,
      );
    }
    constraintName = null;
  }
}

/**
 * Takes SQLite's `ON CONFLICT <action>` after a constraint and warns that `owner`, a table or
 * `Column table.column`, does not keep it; false when none comes next.
 */
export function acceptConflictClause(
  reader: TokenReader,
  builder: SqlSchemaBuilder,
  owner: string,
): boolean {
  const line = reader.line;
  if (reader.flavor !== "sqlite" || !reader.acceptWords("ON", "CONFLICT")) {
    return false;
  }
  const action = reader.next()?.value.toUpperCase() ?? "";
  builder.warn(line, `${owner}: ON CONFLICT ${action} is not kept`);
  return true;
}

/** `GENERATED { ALWAYS | BY DEFAULT } AS IDENTITY [(...)]` or a computed column. */
function readGenerated(
  reader: TokenReader,
  column: Column,
  builder: SqlSchemaBuilder,
  line: number,
): void {
  if (!reader.acceptWords("ALWAYS")) {
    reader.acceptWords("BY", "DEFAULT");
  }
  if (reader.acceptWords("AS", "IDENTITY")) {
    reader.readParenthesized();
    column.auto_increment = true;
    column.nullable = false;
    return;
  }
  if (reader.acceptWords("AS")) {
    warnComputed(reader, column, builder, line);
  }
}

function warnComputed(
  reader: TokenReader,
  column: Column,
  builder: SqlSchemaBuilder,
  line: number,
): void {
  const expression = reader.readParenthesized() ?? [];
  if (reader.isAnyWord(["STORED", "VIRTUAL", "PERSISTENT"])) {
    reader.next();
  }
  builder.warn(
    line,
    `Column ${column.name} is computed from (${reader.textOf(expression)}); it is imported as a plain column`,
  );
}

/** `CHECK (...) [NOT] ENFORCED`, `NO INHERIT`, `NOT VALID`: options with nothing to keep. */
export function skipCheckOptions(reader: TokenReader): void {
  while (
    reader.acceptWords("NOT", "ENFORCED") ||
    reader.acceptWords("ENFORCED") ||
    reader.acceptWords("NO", "INHERIT") ||
    reader.acceptWords("NOT", "VALID")
  ) {
    // Nothing to keep.
  }
}

/** What a column without a type is imported as: SQLite gives it blob affinity. */
function untypedColumnType(reader: TokenReader): ReadColumnType | null {
  if (reader.flavor !== "sqlite") {
    return null;
  }
  return {
    type: { name: "blob", params: [], array_dims: 0 },
    enumName: null,
    isSerial: false,
    unsigned: false,
    isUntyped: true,
  };
}

/** Reads what a column holds; SQL Server writes an expression for a computed one, and no type. */
function readTypeOfColumn(
  reader: TokenReader,
  columnName: string,
  context: ColumnContext,
): ReadColumnType | null {
  if (reader.flavor !== "sqlserver") {
    return readColumnType(reader);
  }
  const columnLabel = `${context.imported.table.name}.${columnName}`;
  return reader.isWord("AS")
    ? readSqlserverComputedType(reader, context.builder, columnLabel)
    : readSqlserverColumnType(reader, context.builder, columnLabel);
}

/** Reads a whole column definition into the table; false when it is not one. */
export function readColumnDefinition(reader: TokenReader, context: ColumnContext): boolean {
  const nameLine = reader.line;
  const name = reader.readName();
  if (name === null) {
    return false;
  }
  const written = readTypeOfColumn(reader, name, context) ?? untypedColumnType(reader);
  if (!written) {
    context.builder.warn(
      reader.line,
      `Column ${context.imported.table.name}.${name} has no type; it was not imported`,
    );
    return false;
  }
  if (written.isUntyped) {
    context.builder.warn(
      nameLine,
      `Column ${context.imported.table.name}.${name} has no type; it was imported as blob, which SQLite treats the same`,
    );
  }
  const column: Column = {
    id: context.builder.makeId(),
    name,
    type: written.type,
    nullable: written.nullable ?? !written.isSerial,
    primary_key: false,
    unique: written.isSerial && reader.flavor === "mysql",
    auto_increment: written.isSerial,
    identity: null,
    unsigned: written.unsigned,
    default: null,
    checks: [],
    comment: "",
  };
  readColumnOptions(reader, column, "name" in written.type ? written.type.name : "", context);
  context.imported.table.columns.push(column);
  if (written.enumName) {
    context.imported.enumNames.set(column.id, written.enumName);
  }
  return true;
}
