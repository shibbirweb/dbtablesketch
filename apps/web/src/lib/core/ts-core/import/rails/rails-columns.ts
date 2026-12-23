// One column of a Rails `schema.rb` (IM-10.3): its type through the table of `rails-types.ts` or as
// SQL when it is written that way, then its options as Rails reads them
// (`abstract/schema_definitions.rb`, `new_column_definition`, 8.1).
import type { Column, Default } from "@dbtablesketch/core-protocol";

import { dialectNames } from "../convert-import";
import { numericTypes, readColumnType } from "../sql/column-definition";
import type { ImportedTable, SqlSchemaBuilder } from "../sql/sql-schema-builder";
import type { QualifiedName } from "../sql/token-reader";
import { addRailsIndex, generatedIndexName } from "./rails-indexes";
import { tableNameOf } from "./rails-keys";
import { RailsOptions } from "./rails-options";
import { readSqlText } from "./rails-sql";
import { arrayStandIn, railsTypes, sizedType, type RailsDialect } from "./rails-types";
import type { RubyPair, RubyValue } from "./ruby-calls";

export type RailsContext = { builder: SqlSchemaBuilder; dialect: RailsDialect };

export type WrittenColumn = {
  name: string;
  /** The Rails type or, where Rails has none of this name, the SQL type. */
  typeName: string;
  options: readonly RubyPair[];
  line: number;
};

type FoundType = Pick<Column, "type" | "unsigned"> & {
  countsUp: boolean;
  /** The enum to look up when it is a PostgreSQL type of the application's own. */
  enumName: QualifiedName | null;
};

/** Options that a column of a diagram has no place for. */
const optionsWithoutPlace = [
  "collation",
  "charset",
  "size",
  "limit",
  "precision",
  "scale",
  "first",
  "after",
  "enum_type",
  "if_exists",
  "if_not_exists",
];

/** The types whose key counts by itself (`integer_like_primary_key?`, and PostgreSQL's serials). */
const countingKeyTypes = ["integer", "bigint", "serial", "bigserial"];

const plainNumber = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/;
const plainDecimal = /^-?\d+(\.\d+)?$/;

/** The type of the column in the dialect; null when its text is no type. */
function findType(
  typeName: string,
  options: RailsOptions,
  context: RailsContext,
): FoundType | null {
  const { dialect, builder } = context;
  if (typeName === "enum") {
    return enumType(options, context);
  }
  const typeInDialect = railsTypes.get(typeName)?.[dialect];
  if (!typeInDialect) {
    return readWrittenType(typeName, options, builder);
  }
  const precision = options.valueOf("precision");
  const { name, params, refused } = sizedType(
    typeInDialect,
    {
      limit: options.numberOf("limit"),
      precision: precision?.kind === "nil" ? "none" : options.numberOf("precision"),
      scale: options.numberOf("scale"),
      size: options.nameOf("size"),
    },
    dialect,
  );
  for (const key of refused) {
    options.warnNotUnderstood(key);
  }
  if (typeInDialect.isNearest) {
    const written = params.length > 0 ? `${name}(${params.join(",")})` : name;
    options.warn(
      `${typeName} is not a type of ${dialectNames[dialect]}; it was imported as ${written}`,
    );
  }
  return {
    type: { name, params, array_dims: 0 },
    unsigned: typeInDialect.isUnsigned,
    countsUp: typeInDialect.countsUp,
    enumName: null,
  };
}

/** What holds the values of an array in a database without them. */
function arrayStandInType(options: RailsOptions, dialect: RailsDialect): FoundType {
  options.warn(`${dialectNames[dialect]} has no arrays; it was imported as ${arrayStandIn}`);
  return {
    type: { name: arrayStandIn, params: [], array_dims: 0 },
    unsigned: false,
    countsUp: false,
    enumName: null,
  };
}

/** A type Rails passes on as written: `t.column "mood", "enum('good','bad')"`. */
function readWrittenType(
  typeName: string,
  options: RailsOptions,
  builder: SqlSchemaBuilder,
): FoundType | null {
  return readSqlText(typeName, builder.flavor, (reader) => {
    const read = readColumnType(reader);
    if (read && !reader.isAtEnd) {
      options.warn(`${reader.textOf(reader.rest())} was not understood and is left out`);
    }
    return read && { ...read, countsUp: read.isSerial };
  });
}

/** `t.enum "status", enum_type: "order_status"`; the enums of the file are read before its tables. */
function enumType(options: RailsOptions, context: RailsContext): FoundType {
  const written = options.nameOf("enum_type");
  const enumName = written === null ? null : tableNameOf(written, context);
  const isDefined = enumName !== null && context.builder.findEnum(enumName) !== undefined;
  if (!isDefined) {
    const missing = written === null ? "it names no enum_type" : `enum ${written} is not defined`;
    options.warn(`${missing}; it was imported as text`);
  }
  return {
    type: { name: isDefined ? enumName.name : "text", params: [], array_dims: 0 },
    unsigned: false,
    countsUp: false,
    enumName: isDefined ? enumName : null,
  };
}

/** A value as JSON, the way Rails writes a `json` default; null when a part cannot be read. */
function jsonTextOf(value: RubyValue): string | null {
  switch (value.kind) {
    case "text":
    case "symbol":
      return JSON.stringify(value.value);
    case "number": {
      const digits = value.value.replaceAll("_", "");
      return plainNumber.test(digits) ? digits : null;
    }
    case "boolean":
      return String(value.value);
    case "nil":
      return "null";
    case "list": {
      const written = value.values.map(jsonTextOf);
      return written.includes(null) ? null : `[${written.join(",")}]`;
    }
    case "pairs": {
      const written = value.pairs.map((pair) => {
        const text = jsonTextOf(pair.value);
        return text === null ? null : `${JSON.stringify(pair.key)}:${text}`;
      });
      return written.includes(null) ? null : `{${written.join(",")}}`;
    }
    default:
      return null;
  }
}

/** A list as PostgreSQL writes an array (`{a,"b c"}`); null when a part cannot be read. */
function arrayTextOf(value: RubyValue): string | null {
  if (value.kind === "list") {
    const written = value.values.map(arrayTextOf);
    return written.includes(null) ? null : `{${written.join(",")}}`;
  }
  if (value.kind === "text" || value.kind === "symbol") {
    const needsQuotes = /^$|^null$|[{}",\\ \t\n\r\v\f]/i.test(value.value);
    return needsQuotes ? `"${value.value.replace(/["\\]/g, "\\$&")}"` : value.value;
  }
  return value.kind === "nil" ? "NULL" : value.kind === "pairs" ? null : jsonTextOf(value);
}

/** The default a value stands for, undefined when it cannot be read. */
function defaultOf(
  value: RubyValue,
  typeName: string,
  isArray: boolean,
): Default | null | undefined {
  switch (value.kind) {
    case "nil":
      return null;
    case "boolean":
      return { kind: "boolean", value: value.value };
    case "number": {
      const digits = value.value.replaceAll("_", "");
      return plainNumber.test(digits) ? { kind: "number", value: Number(digits) } : undefined;
    }
    case "text":
    case "symbol":
      // Rails writes the default of a decimal as a text (`default: "0.0"`).
      if (!isArray && numericTypes.has(typeName) && plainDecimal.test(value.value)) {
        return { kind: "number", value: Number(value.value) };
      }
      // Rails does not quote the call of a function for a `uuid` (`postgresql/quoting.rb`).
      if (typeName === "uuid" && value.value.includes("()")) {
        return { kind: "expression", value: value.value };
      }
      return { kind: "string", value: value.value };
    case "lambda":
      return value.text.trim() === "" ? undefined : { kind: "expression", value: value.text };
    case "list":
    case "pairs": {
      if (typeName === "hstore" && !isArray) {
        const isEmpty = value.kind === "pairs" && value.pairs.length === 0;
        return isEmpty ? { kind: "string", value: "" } : undefined;
      }
      const written = isArray ? arrayTextOf(value) : jsonTextOf(value);
      return written === null ? undefined : { kind: "string", value: written };
    }
    default:
      return undefined;
  }
}

/** Reads the column into the table, with its index when it asks for one. */
export function addRailsColumn(
  context: RailsContext,
  imported: ImportedTable,
  written: WrittenColumn,
): void {
  const { builder, dialect } = context;
  const { name, line } = written;
  const { table } = imported;
  const options = new RailsOptions(written.options, `Column ${table.name}.${name}`, line, builder);
  let { typeName } = written;
  if (typeName === "virtual") {
    typeName = options.nameOf("type") ?? "";
    const expression = options.nameOf("as") ?? "";
    options.valueOf("stored");
    builder.warn(
      line,
      `Column ${name} is computed from (${expression}); it is imported as a plain column`,
    );
  }
  const isPrimaryKey = options.booleanOf("primary_key") === true || typeName === "primary_key";
  // It counts unless it has a default, `nil` included; SQLite then makes its one counting type of it.
  const isCountingKey =
    isPrimaryKey && countingKeyTypes.includes(typeName) && !options.has("default");
  const isArray = options.booleanOf("array") === true;
  const hasArrays = dialect === "postgresql";
  const found =
    isArray && !hasArrays
      ? arrayStandInType(options, dialect)
      : findType(
          isCountingKey && dialect === "sqlite" ? "primary_key" : typeName,
          options,
          context,
        );
  if (!found) {
    builder.warn(line, `Column ${table.name}.${name} has no type; it was not imported`);
    return;
  }
  const hasUnsigned = dialect === "mysql" || dialect === "mariadb";
  const isWrittenUnsigned = options.booleanOf("unsigned") === true;
  if (isWrittenUnsigned && !hasUnsigned) {
    options.warn(`unsigned is not kept, as ${dialectNames[dialect]} has no unsigned numbers`);
  }
  if (isArray && hasArrays) {
    found.type.array_dims = Math.max(found.type.array_dims, 1);
  }
  const isNullable = options.booleanOf("null") !== false;
  const writtenCount = options.booleanOf("auto_increment");
  const column: Column = {
    id: builder.makeId(),
    name,
    type: found.type,
    nullable: isNullable && !isPrimaryKey && !found.countsUp,
    primary_key: isPrimaryKey,
    unique: false,
    auto_increment: writtenCount ?? (found.countsUp || isCountingKey),
    identity: null,
    unsigned: found.unsigned || (isWrittenUnsigned && hasUnsigned),
    default: null,
    checks: [],
    comment: options.nameOf("comment") ?? "",
  };
  const writtenDefault = options.valueOf("default");
  if (
    dialect === "postgresql" &&
    writtenDefault?.kind === "lambda" &&
    /^\s*nextval\(/i.test(writtenDefault.text)
  ) {
    column.auto_increment = true;
  } else if (writtenDefault) {
    const typeInDiagram = "name" in column.type ? column.type.name : "";
    const read = defaultOf(writtenDefault, typeInDiagram, column.type.array_dims > 0);
    if (read === undefined) {
      options.warnNotUnderstood("default");
    }
    column.default = read ?? null;
  }
  const index = options.switchOf("index");
  options.warnAboutRest(optionsWithoutPlace);
  table.columns.push(column);
  if (found.enumName) {
    imported.enumNames.set(column.id, found.enumName);
  }
  if (index) {
    const columns = [name];
    const indexName = generatedIndexName(imported, columns);
    addRailsIndex(context, imported, { columns, name: indexName, options: index, line });
  }
}
