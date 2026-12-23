// The statements only SQL Server has (DB-15.4): types of the script's own, comments as extended
// properties, and the words that steer a script (`IF`, `BEGIN`, `PRINT`).
import { findColumn } from "../foreign-key-columns";
import { readSqlserverColumnType, writtenTypeText } from "./sqlserver-columns";
import type { SqlSchemaBuilder } from "./sql-schema-builder";
import { statementSummary, type StatementKind } from "./statement-kinds";
import { splitAtCommas, type TokenReader } from "./token-reader";

/** `CREATE TYPE name FROM type [NOT NULL]`: its columns get the type behind it. */
const createScriptType: StatementKind = {
  name: "CREATE TYPE FROM",
  matches: (reader) =>
    reader.flavor === "sqlserver" &&
    reader.isWord("CREATE", "TYPE") &&
    reader.tokens.some((token) => token.kind === "word" && token.value.toUpperCase() === "FROM"),
  read(reader, builder, statement) {
    reader.acceptWords("CREATE", "TYPE");
    const name = reader.readQualifiedName();
    const read = reader.acceptWords("FROM")
      ? readSqlserverColumnType(reader, builder, name?.name ?? "")
      : null;
    if (!name || !read) {
      builder.skip(statement.line, statementSummary(reader));
      return;
    }
    builder.addScriptType(name, {
      type: read.type,
      nullable: !reader.isWord("NOT", "NULL"),
    });
    builder.warn(
      statement.line,
      `Type ${name.name} is not kept; its columns are imported as ${writtenTypeText(read.type)}`,
    );
  },
};

/** The parameters of `sp_addextendedproperty`, in the order they have without their names. */
const extendedPropertyParameters = [
  "@NAME",
  "@VALUE",
  "@LEVEL0TYPE",
  "@LEVEL0NAME",
  "@LEVEL1TYPE",
  "@LEVEL1NAME",
  "@LEVEL2TYPE",
  "@LEVEL2NAME",
];

/** The name of the procedure a statement runs, or null; the reader moves to its parameters. */
function readProcedureName(reader: TokenReader): string | null {
  if (!reader.acceptWords("EXEC")) {
    reader.acceptWords("EXECUTE");
  }
  return reader.readNameParts().at(-1)?.toLowerCase() ?? null;
}

/**
 * The parameters by name, each without its quotes; `NULL` is left out. Null when one is a variable,
 * whose value the script works out.
 */
function readExtendedProperty(reader: TokenReader): Map<string, string> | null {
  const values = new Map<string, string>();
  for (const [position, part] of splitAtCommas(reader.rest()).entries()) {
    const isNamed = part[1]?.value === "=";
    const name = isNamed ? part[0]!.value.toUpperCase() : extendedPropertyParameters[position];
    const token = part[isNamed ? 2 : 0];
    if (!name || !token || (token.kind === "word" && token.value.startsWith("@"))) {
      return null;
    }
    if (token.kind !== "word" || token.value.toUpperCase() !== "NULL") {
      values.set(name, token.value);
    }
  }
  return values;
}

/** `sp_addextendedproperty` with `MS_Description`: the comment of a schema, a table or a column. */
const extendedProperty: StatementKind = {
  name: "sp_addextendedproperty",
  matches: (reader) =>
    reader.flavor === "sqlserver" &&
    readProcedureName(reader.readerFor(reader.tokens)) === "sp_addextendedproperty",
  read(reader, builder, statement) {
    readProcedureName(reader);
    const values = readExtendedProperty(reader);
    if (!values) {
      builder.skip(statement.line, statementSummary(reader));
      return;
    }
    if (values.get("@NAME")?.toUpperCase() !== "MS_DESCRIPTION") {
      return;
    }
    setDescription(values, builder, statement.line);
  },
};

/** Sets the comment; the ones of objects a diagram does not have (a view, a key) are passed over. */
function setDescription(values: Map<string, string>, builder: SqlSchemaBuilder, line: number) {
  const comment = values.get("@VALUE") ?? "";
  const levelType = (level: number) => values.get(`@LEVEL${level}TYPE`)?.toUpperCase();
  const levelName = (level: number) => values.get(`@LEVEL${level}NAME`) ?? "";
  // Older scripts name the schema as its user.
  if (levelType(0) !== "SCHEMA" && levelType(0) !== "USER") {
    return;
  }
  if (levelType(1) === undefined) {
    builder.setSchemaComment(levelName(0), comment);
    return;
  }
  const isColumn = levelType(2) === "COLUMN";
  if (levelType(1) !== "TABLE" || (levelType(2) !== undefined && !isColumn)) {
    return;
  }
  const imported = builder.requireTable(
    { schema: levelName(0), name: levelName(1) },
    line,
    "sp_addextendedproperty",
  );
  if (!imported) {
    return;
  }
  if (!isColumn) {
    imported.table.comment = comment;
    return;
  }
  const column = findColumn(imported.table, levelName(2));
  if (column) {
    column.comment = comment;
  } else {
    builder.warn(
      line,
      `sp_addextendedproperty names column ${levelName(1)}.${levelName(2)}, which does not exist`,
    );
  }
}

/** Words that steer a script or print from it, and permissions: nothing to import or to list. */
const scriptControl: StatementKind = {
  name: "script control",
  matches: (reader) =>
    reader.flavor === "sqlserver" &&
    (reader.isAnyWord([
      "IF",
      "ELSE",
      "END",
      "PRINT",
      "DECLARE",
      "DENY",
      "RAISERROR",
      "THROW",
      "RETURN",
      "WHILE",
      "WAITFOR",
      "CHECKPOINT",
      "DBCC",
    ]) ||
      reader.isWord("ALTER", "AUTHORIZATION")),
  read: () => {},
};

export const sqlserverStatementKinds: readonly StatementKind[] = [
  createScriptType,
  extendedProperty,
  scriptControl,
];
