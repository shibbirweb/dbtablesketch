// What only SQL Server writes in a column or a key (DB-15.4): types named in brackets and types the
// script makes itself, computed columns without a type, identities, and the options that say how the
// server stores or protects a column, which a diagram has no place for.
import type { Column, ColumnType } from "@dbtablesketch/core-protocol";

import {
  closingParenthesisOf,
  withoutOuterParentheses,
  type ReadColumnType,
} from "./column-definition";
import type { SqlSchemaBuilder } from "./sql-schema-builder";
import { isDefaultSchema, type Token } from "./sql-statements";
import { splitAtCommas, type TokenReader } from "./token-reader";

/** Words that may follow a type's first word and belong to its name. */
const typeNameContinuations: Record<string, readonly string[]> = {
  double: ["PRECISION"],
  character: ["VARYING"],
  char: ["VARYING"],
  binary: ["VARYING"],
  national: ["CHARACTER", "CHAR", "TEXT"],
  "national character": ["VARYING"],
  "national char": ["VARYING"],
};

/** The synonyms of several words (Microsoft's Data type synonyms), written the short way. */
const typeSynonyms: Record<string, string> = {
  character: "char",
  "character varying": "varchar",
  "char varying": "varchar",
  "binary varying": "varbinary",
  "national character": "nchar",
  "national char": "nchar",
  "national character varying": "nvarchar",
  "national char varying": "nvarchar",
  "national text": "ntext",
};

/** Words that end the default or the expression of a column, beside those of every dialect. */
const wordsAfterDefault = [
  "IDENTITY",
  "ROWGUIDCOL",
  "SPARSE",
  "PERSISTED",
  "MASKED",
  "FOREIGN",
  "WITH",
];

/** Words that end the expression of a computed column; `NOT` and `NULL` may be part of it. */
const wordsAfterComputed = [
  "PERSISTED",
  "CONSTRAINT",
  "PRIMARY",
  "UNIQUE",
  "CHECK",
  "FOREIGN",
  "REFERENCES",
];

/** Options of one word that change nothing in a diagram. */
const storageWords = [
  "ROWGUIDCOL",
  "SPARSE",
  "PERSISTED",
  "FILESTREAM",
  "HIDDEN",
  "MASKED",
  "ENCRYPTED",
];

function namedType(name: string, params: (number | string)[] = []): ReadColumnType {
  return {
    type: { name, params, array_dims: 0 },
    enumName: null,
    isSerial: false,
    unsigned: false,
  };
}

/** Whether a SQL Server default ends here; `FOR` names its column, but not in `NEXT VALUE FOR`. */
export function endsSqlserverDefault(reader: TokenReader): boolean {
  return (
    reader.flavor === "sqlserver" &&
    (reader.isAnyWord(wordsAfterDefault) || (reader.isWord("FOR") && !reader.followsWord("VALUE")))
  );
}

/** Skips `CLUSTERED` or `NONCLUSTERED [HASH]`: a diagram does not say how a key is stored. */
export function skipClustering(reader: TokenReader): void {
  if (
    reader.flavor === "sqlserver" &&
    (reader.acceptWords("CLUSTERED") || reader.acceptWords("NONCLUSTERED"))
  ) {
    reader.acceptWords("HASH");
  }
}

/** The type's parameters: `max` in lower case (DB-15.2), numbers, else the text as written. */
function readTypeParams(reader: TokenReader): (number | string)[] {
  return splitAtCommas(reader.readParenthesized() ?? []).map((part) => {
    const token = part[0]!;
    if (part.length === 1 && token.kind === "number") {
      return Number(token.value);
    }
    return part.length === 1 && token.value.toLowerCase() === "max" ? "max" : reader.textOf(part);
  });
}

/** Reads a type of one or two names, `[sys].[geography]` or `[dbo].[Phone]`; null when none comes. */
export function readSqlserverColumnType(
  reader: TokenReader,
  builder: SqlSchemaBuilder,
  columnLabel: string,
): ReadColumnType | null {
  const line = reader.line;
  const written = reader.readQualifiedName();
  if (!written) {
    return null;
  }
  const isSystemType = written.schema?.toLowerCase() === "sys";
  const scriptType = isSystemType ? undefined : builder.findScriptType(written);
  if (scriptType) {
    return {
      ...namedType(""),
      type: structuredClone(scriptType.type),
      nullable: scriptType.nullable,
    };
  }
  let name = written.name.toLowerCase();
  while (reader.isAnyWord(typeNameContinuations[name] ?? [])) {
    name += ` ${reader.next()!.value.toLowerCase()}`;
  }
  name = typeSynonyms[name] ?? name;
  if (name === "sysname") {
    // The server's own name for this type, never null.
    return { ...namedType("nvarchar", [128]), nullable: false };
  }
  const params = readTypeParams(reader);
  if (written.schema && !isSystemType && !isDefaultSchema(reader.flavor, written.schema)) {
    return namedType(`${written.schema}.${written.name}`, params);
  }
  if (name === "xml" && params.length > 0) {
    builder.warn(line, `Column ${columnLabel}: the XML schema ${params.join(", ")} is not kept`);
    return namedType(name);
  }
  return namedType(name, params);
}

/** The type an expression is turned into by one `CONVERT(type, ...)` or `CAST(... AS type)`. */
function convertedType(
  reader: TokenReader,
  expression: Token[],
  builder: SqlSchemaBuilder,
  columnLabel: string,
): ReadColumnType | null {
  const callName = expression[0]?.value.toUpperCase();
  const call = expression.slice(1);
  if (call[0]?.value !== "(" || closingParenthesisOf(call) !== call.length - 1) {
    return null;
  }
  const inside = call.slice(1, -1);
  if (callName === "CONVERT" || callName === "TRY_CONVERT") {
    const typeReader = reader.readerFor(splitAtCommas(inside)[0] ?? []);
    return readSqlserverColumnType(typeReader, builder, columnLabel);
  }
  if (callName === "CAST" || callName === "TRY_CAST") {
    const typeReader = reader.readerFor(inside);
    typeReader.readUntil((next) => next.isWord("AS"));
    typeReader.next();
    return readSqlserverColumnType(typeReader, builder, columnLabel);
  }
  return null;
}

/**
 * Reads `AS expression` of a computed column. A diagram has no computed columns, so it becomes a
 * plain one with a warning. The script does not write its type; when the expression does not name
 * one either, it is `sql_variant`, which holds a value of almost any type.
 */
export function readSqlserverComputedType(
  reader: TokenReader,
  builder: SqlSchemaBuilder,
  columnLabel: string,
): ReadColumnType {
  const line = reader.line;
  reader.next();
  const expression = withoutOuterParentheses(
    reader.readExpression((next) => next.isAnyWord(wordsAfterComputed)),
  );
  const type = convertedType(reader, expression, builder, columnLabel);
  builder.warn(
    line,
    `Column ${columnLabel} is computed from (${reader.textOf(expression)}); it is imported as a plain column${
      type ? "" : " of type sql_variant, since the script does not write its type"
    }`,
  );
  return { ...(type ?? namedType("sql_variant")), nullable: true };
}

/** Reads a number with its sign, as an identity's seed and increment have it. */
function signedNumber(reader: TokenReader, tokens: Token[] | undefined): number {
  const value = Number(reader.textOf(tokens ?? []).replace(/\s+/g, ""));
  return tokens && Number.isFinite(value) ? value : 1;
}

/** Skips where and how the server stores a key: `WITH (...)`, `WITH FILLFACTOR = 80`, `ON [PRIMARY]`. */
function skipStorage(reader: TokenReader): boolean {
  if (reader.isWord("CLUSTERED") || reader.isWord("NONCLUSTERED")) {
    skipClustering(reader);
    return true;
  }
  if (reader.acceptWords("WITH")) {
    if (reader.acceptWords("FILLFACTOR")) {
      reader.acceptSymbol("=");
    }
    reader.skipOne();
    return true;
  }
  if (reader.acceptWords("ON")) {
    reader.readName();
    reader.readParenthesized();
    return true;
  }
  return false;
}

/**
 * Takes an identity (`IDENTITY(seed, increment)`, 1 and 1 when not written) or an option a diagram
 * does not keep; false when the next words are neither.
 */
export function acceptSqlserverColumnOption(reader: TokenReader, column: Column): boolean {
  if (reader.flavor !== "sqlserver") {
    return false;
  }
  if (reader.acceptWords("IDENTITY")) {
    const [seed, increment] = splitAtCommas(reader.readParenthesized() ?? []);
    column.identity = {
      seed: signedNumber(reader, seed),
      increment: signedNumber(reader, increment),
    };
    column.auto_increment = true;
    column.nullable = false;
    return true;
  }
  if (reader.acceptWords("NOT", "FOR", "REPLICATION")) {
    return true;
  }
  if (reader.acceptWords("GENERATED", "ALWAYS", "AS")) {
    // `ROW START` or `ROW END`: the period of a versioned table.
    reader.next();
    reader.next();
    return true;
  }
  if (reader.isAnyWord(storageWords)) {
    reader.next();
    return true;
  }
  return skipStorage(reader);
}

/** The type as the log shows it: `nvarchar(50)`. */
export function writtenTypeText(type: ColumnType): string {
  if (!("name" in type)) {
    return "";
  }
  return type.params.length > 0 ? `${type.name}(${type.params.join(",")})` : type.name;
}
