// The SQL statements the importer understands, one entry each (IM-05, IM-06). The first entry
// whose `matches` accepts a statement reads it. Statements that only set up a session (SET,
// LOCK, GRANT, ownership) are passed over quietly; everything else the importer does not read
// (views, triggers, functions, procedures, INSERT and COPY data) is listed as skipped (IM-06.1).
import { findColumn } from "../foreign-key-columns";
import { readColumnDefinition, readDefault, type ColumnContext } from "./column-definition";
import type { SqlSchemaBuilder } from "./sql-schema-builder";
import type { SqlStatement, Token } from "./sql-statements";
import { skipClustering } from "./sqlserver-columns";
import { sqlserverStatementKinds } from "./sqlserver-statements";
import {
  readIncludedColumns,
  readIndexCondition,
  readIndexParts,
  readTableConstraint,
  startsTableConstraint,
} from "./table-constraint";
import { splitAtCommas, type TokenReader } from "./token-reader";

export type StatementKind = {
  name: string;
  matches: (reader: TokenReader) => boolean;
  read: (reader: TokenReader, builder: SqlSchemaBuilder, statement: SqlStatement) => void;
};

/**
 * How a skipped statement is listed: its start, on one line, at most 100 characters, without
 * the markers of MySQL versioned comments around its words.
 */
export function statementSummary(reader: TokenReader): string {
  const text = reader
    .textOf(reader.tokens)
    .replace(/\/\*M?!\d*|\*\//g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 100 ? `${text.slice(0, 97)}...` : text;
}

/** Takes `CREATE`, then any of these words, then says whether `objectWords` follow. */
function createsObject(reader: TokenReader, objectWords: string[]): boolean {
  if (!reader.isWord("CREATE")) {
    return false;
  }
  let offset = 1;
  while (
    reader.peek(offset)?.kind === "word" &&
    ["OR", "REPLACE", "ALTER", "GLOBAL", "LOCAL", "TEMPORARY", "TEMP", "UNLOGGED"].includes(
      reader.peek(offset)!.value.toUpperCase(),
    )
  ) {
    offset += 1;
  }
  return objectWords.every(
    (word, index) => reader.peek(offset + index)?.value.toUpperCase() === word,
  );
}

function skipCreateWords(reader: TokenReader, objectWord: string): void {
  while (!reader.isAtEnd && !reader.acceptWords(objectWord)) {
    reader.next();
  }
}

/** Reads the parts of a table; the columns first, so keys written before a column still find it. */
function readTableParts(reader: TokenReader, tokens: Token[], context: ColumnContext): void {
  const parts = splitAtCommas(tokens);
  const isConstraint = (part: Token[]) => startsTableConstraint(reader.readerFor(part));
  for (const part of parts.filter((candidate) => !isConstraint(candidate))) {
    readColumnDefinition(reader.readerFor(part), context);
  }
  for (const part of parts.filter(isConstraint)) {
    readTableConstraint(reader.readerFor(part), context);
  }
}

const createTable: StatementKind = {
  name: "CREATE TABLE",
  matches: (reader) => createsObject(reader, ["TABLE"]),
  read(reader, builder, statement) {
    skipCreateWords(reader, "TABLE");
    reader.acceptWords("IF", "NOT", "EXISTS");
    const name = reader.readQualifiedName();
    const definitions = name ? reader.readParenthesized() : null;
    if (!name || !definitions) {
      // `CREATE TABLE ... AS SELECT`, `LIKE`, `PARTITION OF`: nothing to read column by column.
      builder.skip(statement.line, statementSummary(reader));
      return;
    }
    if (reader.flavor === "sqlite" && name.name.toLowerCase().startsWith("sqlite_")) {
      // SQLite's own tables (`sqlite_sequence`, `sqlite_stat1`), which `.schema` writes too.
      builder.skip(statement.line, statementSummary(reader));
      return;
    }
    if (reader.flavor === "sqlserver" && name.name.startsWith("#")) {
      // A temporary table, gone when the script ends.
      builder.skip(statement.line, statementSummary(reader));
      return;
    }
    const imported = builder.addTable(name, statement.line);
    readTableParts(reader, definitions, { imported, builder });
    readTableOptions(reader, builder, imported.table.name, (comment) => {
      imported.table.comment = comment;
    });
  },
};

/** How many partitions of a table the import log names; a table can have thousands. */
const namedPartitionCount = 10;

/**
 * Reads what follows the `PARTITION BY` of MySQL and MariaDB, the last part of the statement, and
 * warns that the table comes in without its partitions, naming those that have a name.
 */
function readPartitions(
  reader: TokenReader,
  builder: SqlSchemaBuilder,
  tableName: string,
  line: number,
): void {
  const names: string[] = [];
  while (!reader.isAtEnd) {
    const group = reader.readParenthesized();
    if (!group) {
      reader.next();
      continue;
    }
    // `RANGE (expression)` has brackets too.
    for (const part of splitAtCommas(group)) {
      const partReader = reader.readerFor(part);
      if (partReader.acceptWords("PARTITION")) {
        const name = partReader.readName();
        if (name !== null) {
          names.push(name);
        }
      }
    }
  }
  const furtherCount = Math.max(names.length - namedPartitionCount, 0);
  const named = names.length > 0 ? ` ${names.slice(0, namedPartitionCount).join(", ")}` : "";
  const more = furtherCount > 0 ? ` and ${furtherCount} more` : "";
  builder.warn(line, `Table ${tableName}: its partitions${named}${more} are not kept`);
}

/**
 * `ENGINE=InnoDB COMMENT='...'`, the partitions of MySQL, PostgreSQL's `INHERITS (...)` and SQLite's `WITHOUT ROWID` and
 * `STRICT` after the columns.
 */
function readTableOptions(
  reader: TokenReader,
  builder: SqlSchemaBuilder,
  tableName: string,
  setComment: (comment: string) => void,
): void {
  while (!reader.isAtEnd) {
    const line = reader.line;
    if (reader.acceptWords("COMMENT")) {
      reader.acceptSymbol("=");
      setComment(reader.readString() ?? "");
    } else if (reader.flavor === "mysql" && reader.acceptWords("PARTITION", "BY")) {
      readPartitions(reader, builder, tableName, line);
    } else if (reader.acceptWords("INHERITS")) {
      reader.readParenthesized();
      builder.warn(
        line,
        `Table ${tableName} inherits from another table; only its own columns were imported`,
      );
    } else if (reader.flavor === "sqlite" && reader.acceptWords("WITHOUT", "ROWID")) {
      builder.warn(line, `Table ${tableName}: WITHOUT ROWID is not kept`);
    } else if (reader.flavor === "sqlite" && reader.acceptWords("STRICT")) {
      builder.warn(line, `Table ${tableName}: STRICT is not kept`);
    } else {
      reader.skipOne();
    }
  }
}

const createIndex: StatementKind = {
  name: "CREATE INDEX",
  matches: (reader) =>
    createsObject(reader, ["INDEX"]) ||
    createsObject(reader, ["UNIQUE", "INDEX"]) ||
    createsObject(reader, ["FULLTEXT", "INDEX"]) ||
    createsObject(reader, ["SPATIAL", "INDEX"]) ||
    (reader.flavor === "sqlserver" &&
      ["CLUSTERED", "NONCLUSTERED"].some(
        (clustering) =>
          createsObject(reader, [clustering, "INDEX"]) ||
          createsObject(reader, ["UNIQUE", clustering, "INDEX"]),
      )),
  read(reader, builder, statement) {
    reader.next();
    skipClustering(reader);
    const kindWord = reader.isWord("INDEX") ? "INDEX" : reader.next()!.value.toUpperCase();
    skipClustering(reader);
    reader.acceptWords("INDEX");
    reader.acceptWords("CONCURRENTLY");
    reader.acceptWords("IF", "NOT", "EXISTS");
    const indexName = reader.isWord("ON") ? null : reader.readName();
    let method: string | null =
      kindWord === "FULLTEXT" || kindWord === "SPATIAL" ? kindWord.toLowerCase() : null;
    if (reader.acceptWords("USING")) {
      method = reader.next()?.value.toLowerCase() ?? method;
    }
    reader.acceptWords("ON");
    reader.acceptWords("ONLY");
    const tableName = reader.readQualifiedName();
    if (reader.acceptWords("USING")) {
      method = reader.next()?.value.toLowerCase() ?? method;
    }
    const parts = reader.readParenthesized();
    if (tableName && builder.isSkippedView(tableName)) {
      builder.skip(statement.line, statementSummary(reader));
      return;
    }
    const imported = tableName
      ? builder.requireTable(tableName, statement.line, `Index ${indexName ?? ""}`.trim())
      : undefined;
    if (!imported || !parts) {
      return;
    }
    let comment = "";
    let kind: "unique" | "index" = kindWord === "UNIQUE" ? "unique" : "index";
    const indexParts = readIndexParts(reader, parts);
    while (!reader.isAtEnd) {
      const line = reader.line;
      // SQL Server's `USING` names the grid of a spatial index, not a kind of index.
      if (reader.flavor !== "sqlserver" && reader.acceptWords("USING")) {
        method = reader.next()?.value.toLowerCase() ?? method;
      } else if (reader.acceptWords("COMMENT")) {
        comment = reader.readString() ?? "";
      } else if (reader.acceptWords("INCLUDE")) {
        readIncludedColumns(reader, { imported, builder }, indexName, line);
      } else if (reader.acceptWords("WHERE")) {
        const index = { name: indexName, kind, parts: indexParts };
        kind = readIndexCondition(reader, { imported, builder }, index, line);
      } else {
        reader.skipOne();
      }
    }
    builder.addIndex(
      imported,
      {
        name: indexName,
        kind,
        method,
        parts: indexParts,
        comment,
      },
      statement.line,
    );
  },
};

const alterTable: StatementKind = {
  name: "ALTER TABLE",
  matches: (reader) => reader.isWord("ALTER", "TABLE"),
  read(reader, builder, statement) {
    reader.next();
    reader.next();
    reader.acceptWords("IF", "EXISTS");
    reader.acceptWords("ONLY");
    const name = reader.readQualifiedName();
    if (name && builder.isSkippedView(name)) {
      // `CLUSTER ON` or `OWNER TO` of a materialized view written as ALTER TABLE.
      builder.skip(statement.line, statementSummary(reader));
      return;
    }
    if (
      reader.flavor === "sqlserver" &&
      name &&
      reader.isWord("DROP") &&
      !builder.findTable(name)
    ) {
      // A script that makes its tables again first drops what an older run left.
      return;
    }
    const imported = name ? builder.requireTable(name, statement.line, "ALTER TABLE") : undefined;
    if (!imported) {
      return;
    }
    const context = { imported, builder };
    if (reader.flavor === "sqlserver") {
      if (!reader.acceptWords("WITH", "CHECK")) {
        reader.acceptWords("WITH", "NOCHECK");
      }
      if (reader.acceptWords("ADD")) {
        // One `ADD` is for every part after it.
        readTableParts(reader, reader.rest(), context);
        return;
      }
      if (reader.isAnyWord(["CHECK", "NOCHECK"])) {
        // `CHECK CONSTRAINT name` switches a constraint on.
        return;
      }
    }
    for (const action of splitAtCommas(reader.rest())) {
      const actionReader = reader.readerFor(action);
      const line = actionReader.line;
      if (actionReader.acceptWords("ADD")) {
        if (readTableConstraint(actionReader, context)) {
          continue;
        }
        actionReader.acceptWords("COLUMN");
        actionReader.acceptWords("IF", "NOT", "EXISTS");
        readColumnDefinition(actionReader, context);
        continue;
      }
      if (actionReader.isWord("ALTER")) {
        alterColumn(actionReader, builder, imported.table, line);
        continue;
      }
      // Ownership, keys switched off during a dump load, storage and the like change nothing here.
      if (
        actionReader.isAnyWord([
          "OWNER",
          "DISABLE",
          "ENABLE",
          "REPLICA",
          "CLUSTER",
          "SET",
          "AUTO_INCREMENT",
          "ATTACH",
          "FORCE",
          "NO",
          "INHERIT",
        ])
      ) {
        continue;
      }
      builder.warn(
        line,
        `ALTER TABLE ${imported.table.name}: ${actionReader.textOf(action)} was not imported`,
      );
    }
  },
};

function alterColumn(
  reader: TokenReader,
  builder: SqlSchemaBuilder,
  table: Parameters<typeof findColumn>[0],
  line: number,
): void {
  reader.next();
  reader.acceptWords("COLUMN");
  const columnName = reader.readName() ?? "";
  const column = findColumn(table, columnName);
  if (!column) {
    builder.warn(
      line,
      `ALTER TABLE ${table.name} changes column ${columnName}, which does not exist`,
    );
    return;
  }
  if (reader.acceptWords("SET", "DEFAULT")) {
    const { value, countsUp } = readDefault(reader, "name" in column.type ? column.type.name : "");
    column.default = value;
    column.auto_increment ||= countsUp;
  } else if (reader.acceptWords("DROP", "DEFAULT")) {
    column.default = null;
  } else if (reader.acceptWords("SET", "NOT", "NULL")) {
    column.nullable = false;
  } else if (reader.acceptWords("DROP", "NOT", "NULL")) {
    column.nullable = true;
  } else if (reader.acceptWords("ADD", "GENERATED")) {
    column.auto_increment = true;
    column.nullable = false;
  } else if (!reader.isAnyWord(["SET"])) {
    builder.warn(
      line,
      `ALTER TABLE ${table.name}: ${reader.textOf(reader.tokens)} was not imported`,
    );
  }
}

const createEnumType: StatementKind = {
  name: "CREATE TYPE AS ENUM",
  matches: (reader) =>
    createsObject(reader, ["TYPE"]) &&
    reader.tokens.some(
      (token, index) =>
        token.value.toUpperCase() === "AS" &&
        reader.tokens[index + 1]?.value.toUpperCase() === "ENUM",
    ),
  read(reader, builder) {
    skipCreateWords(reader, "TYPE");
    const name = reader.readQualifiedName();
    reader.acceptWords("AS", "ENUM");
    const values = reader.readParenthesized() ?? [];
    if (name) {
      builder.addEnum(
        name,
        splitAtCommas(values).map((part) => reader.readerFor(part).readString() ?? ""),
      );
    }
  },
};

const createSchema: StatementKind = {
  name: "CREATE SCHEMA",
  matches: (reader) =>
    reader.isWord("CREATE", "SCHEMA") &&
    (reader.flavor === "postgresql" ||
      // `CREATE SCHEMA AUTHORIZATION owner` names no schema.
      (reader.flavor === "sqlserver" && !reader.isWord("CREATE", "SCHEMA", "AUTHORIZATION"))),
  read(reader, builder) {
    reader.next();
    reader.next();
    reader.acceptWords("IF", "NOT", "EXISTS");
    const schemaName = reader.readName();
    if (schemaName) {
      builder.addSchema(schemaName);
    }
  },
};

const commentOn: StatementKind = {
  name: "COMMENT ON",
  matches: (reader) =>
    reader.isWord("COMMENT", "ON", "TABLE") || reader.isWord("COMMENT", "ON", "COLUMN"),
  read(reader, builder, statement) {
    reader.next();
    reader.next();
    const isColumn = reader.next()!.value.toUpperCase() === "COLUMN";
    const parts = reader.readNameParts();
    reader.acceptWords("IS");
    const comment = reader.readString() ?? "";
    const columnName = isColumn ? parts.pop() : undefined;
    const tableName = parts.pop();
    if (!tableName) {
      return;
    }
    const imported = builder.requireTable(
      { schema: parts.pop() ?? null, name: tableName },
      statement.line,
      "COMMENT ON",
    );
    if (!imported) {
      return;
    }
    if (columnName === undefined) {
      imported.table.comment = comment;
      return;
    }
    const column = findColumn(imported.table, columnName);
    if (column) {
      column.comment = comment;
    } else {
      builder.warn(
        statement.line,
        `COMMENT ON COLUMN names ${tableName}.${columnName}, which does not exist`,
      );
    }
  },
};

const dropTable: StatementKind = {
  name: "DROP TABLE",
  matches: (reader) => reader.isWord("DROP", "TABLE"),
  read(reader, builder) {
    reader.next();
    reader.next();
    reader.acceptWords("IF", "EXISTS");
    for (const part of splitAtCommas(reader.rest())) {
      const name = reader.readerFor(part).readQualifiedName();
      if (name) {
        builder.dropTable(name);
      }
    }
  },
};

/**
 * Statements that only set up the session, permissions, replication or partitions: nothing to
 * import or to list. Permissions include `GRANT`, `REVOKE`, `OWNER TO` and
 * `ALTER DEFAULT PRIVILEGES`; replication is `CREATE PUBLICATION` and `ALTER PUBLICATION`, which
 * hosted dumps such as Supabase's write (DB-03.1).
 */
const sessionSetup: StatementKind = {
  name: "session setup",
  matches: (reader) =>
    reader.isAnyWord([
      "SET",
      "RESET",
      "DROP",
      "LOCK",
      "UNLOCK",
      "START",
      "BEGIN",
      "COMMIT",
      "ROLLBACK",
      "USE",
      "GRANT",
      "REVOKE",
      "SELECT",
      "ANALYZE",
      "VACUUM",
      "FLUSH",
      "PRAGMA",
    ]) ||
    createsObject(reader, ["SEQUENCE"]) ||
    createsObject(reader, ["EXTENSION"]) ||
    createsObject(reader, ["DATABASE"]) ||
    createsObject(reader, ["SCHEMA"]) ||
    reader.isWord("ALTER", "SEQUENCE") ||
    reader.isWord("ALTER", "DATABASE") ||
    reader.isWord("ALTER", "DEFAULT", "PRIVILEGES") ||
    createsObject(reader, ["PUBLICATION"]) ||
    reader.isWord("ALTER", "PUBLICATION") ||
    // pg_dump attaches each partition's index to the partitioned table's index; both are imported.
    (reader.isWord("ALTER", "INDEX") &&
      reader.tokens.some(
        (token, index) =>
          token.value.toUpperCase() === "ATTACH" &&
          reader.tokens[index + 1]?.value.toUpperCase() === "PARTITION",
      )) ||
    reader.isWord("COMMENT", "ON") ||
    (reader.isWord("ALTER") &&
      reader.tokens.some(
        (token, index) =>
          token.value.toUpperCase() === "OWNER" &&
          reader.tokens[index + 1]?.value.toUpperCase() === "TO",
      )),
  read: () => {},
};

/**
 * Views and materialized views: listed as skipped (IM-06.1), and their names kept, so an index on a
 * materialized view or an `ALTER TABLE` of a view is skipped too instead of warned about.
 */
const createView: StatementKind = {
  name: "CREATE VIEW",
  matches: (reader) =>
    createsObject(reader, ["VIEW"]) ||
    createsObject(reader, ["RECURSIVE", "VIEW"]) ||
    createsObject(reader, ["MATERIALIZED", "VIEW"]),
  read(reader, builder, statement) {
    skipCreateWords(reader, "VIEW");
    reader.acceptWords("IF", "NOT", "EXISTS");
    const name = reader.readQualifiedName();
    if (name) {
      builder.skipView(name, statement.line, statementSummary(reader));
    } else {
      builder.skip(statement.line, statementSummary(reader));
    }
  },
};

/** Everything else: listed in the import log as skipped (IM-06.1). */
const otherStatement: StatementKind = {
  name: "other",
  matches: () => true,
  read(reader, builder, statement) {
    builder.skip(statement.line, statementSummary(reader));
  },
};

export const statementKinds: readonly StatementKind[] = [
  ...sqlserverStatementKinds,
  createTable,
  createIndex,
  alterTable,
  createEnumType,
  createSchema,
  commentOn,
  dropTable,
  sessionSetup,
  createView,
  otherStatement,
];
