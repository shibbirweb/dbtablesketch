// Laravel 13 migrations (EX-03): a zip with one file per table in the order of their foreign keys,
// before them the schemas and the enum types of PostgreSQL, and after them the foreign keys of cycles.
// The names Laravel would read as several, and what Blueprint cannot write, are SQL as the SQL
// export writes it.
import type { Column, Diagram, Id, Relationship, Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../../core-failure";
import { exportFileName } from "../export-file-name";
import type { Exporter } from "../exporter";
import { dialectDisplayNames } from "../dialect-display-names";
import { primaryKeyColumnIds } from "../primary-key";
import {
  documentWithoutRefused,
  foreignKeyText,
  isRefusedEnum,
  refusedActions,
  refusedActionText,
  refusedCounterTexts,
  refusedEnumText,
} from "../refused-by-database";
import { manyToManyText, onOneLine, SqlWriter } from "../sql/write-sql";
import { tablesByDependency } from "../table-order";
import { zipMimeType } from "../zip-file";
import { laravelDialectFor, type LaravelDialect } from "./laravel-column-types";
import {
  columnCommentLines,
  columnModifiers,
  columnStatement,
  isForeignIdColumn,
  isPrimaryKeyInSql,
  timestampsStatement,
  type LaravelColumnContext,
} from "./laravel-columns";
import {
  columnNamesOf,
  constrainedCalls,
  foreignKeyCall,
  foreignKeySql,
  indexStatements,
  isForeignKey,
  isForeignKeyWritable,
  isSplitName,
  isSplitTable,
  keyNames,
  orderedKeyColumnIds,
  phpNames,
  tableReference,
  type MigrationContext,
} from "./laravel-keys";
import {
  databaseStatement,
  hasPlaceholder,
  migrationFiles,
  schemaCall,
  type Migration,
  type PhpBlock,
} from "./migration-file";
import { phpCommentLines, phpText } from "./php-text";

/** A foreign key of the export with the table it names. */
type ForeignKey = { relationship: Relationship; to: Table };

/** The foreign keys of a table, by where its file writes them. */
type PlacedForeignKeys = {
  /** On their column, `foreignId('user_id')->constrained('users')`. */
  onColumns: Map<Column, ForeignKey>;
  inTable: ForeignKey[];
  /** To the table itself, once its keys are there. */
  afterTable: ForeignKey[];
  /** With names only SQL can write. */
  inSql: ForeignKey[];
};

class MigrationWriter {
  private readonly context: MigrationContext;
  private readonly tables: readonly Table[];
  /** The tables of the whole diagram, for the foreign keys that leave the export. */
  private readonly wholeTables: ReadonlyMap<Id, Table>;
  private readonly lateForeignKeys: ReadonlySet<Relationship>;

  constructor(
    private readonly document: Diagram,
    private readonly wholeDocument: Diagram,
    private readonly laravel: LaravelDialect,
  ) {
    const writer = new SqlWriter(document, laravel.sql);
    this.context = { document, laravel, writer, names: keyNames(document, writer) };
    this.wholeTables = new Map(wholeDocument.schema.tables.map((table) => [table.id, table]));
    const order = tablesByDependency(document);
    this.tables = order.tables;
    // Where foreign keys stand in the table, they may name one that comes later.
    this.lateForeignKeys = new Set(laravel.sql.foreignKeysInTable ? [] : order.lateForeignKeys);
  }

  migrations(): Migration[] {
    return [
      ...this.schemasAndTypes(),
      ...this.tables.map((table) => this.tableMigration(table)),
      ...this.lateForeignKeysMigration(),
    ];
  }

  private headerComments(): string[] {
    const dialectName = dialectDisplayNames[this.document.dialect];
    return [
      this.document.name,
      `Laravel migration for ${dialectName}, exported from DBTableSketch`,
    ];
  }

  private schemasAndTypes(): Migration[] {
    const { writer } = this.context;
    const schemas = this.document.schema.schemas
      .flatMap((schema) => this.laravel.schemaStatements(schema))
      .map(databaseStatement);
    const types = writer.enumTypeStatements().map(databaseStatement);
    if (schemas.length === 0 && types.length === 0) {
      return [];
    }
    const schemasStay =
      schemas.length > 0 ? ["// The schemas stay, since they may hold other tables"] : [];
    return [
      {
        name: "create_schemas_and_types",
        comments: this.headerComments(),
        up: [schemas, types],
        down: [writer.dropTypeStatements().map(databaseStatement), schemasStay],
      },
    ];
  }

  private lateForeignKeysMigration(): Migration[] {
    const { writer } = this.context;
    const keysByTable = new Map<Table, ForeignKey[]>();
    for (const relationship of this.lateForeignKeys) {
      const from = writer.tables.get(relationship.from.table_id);
      const to = writer.tables.get(relationship.to.table_id);
      if (from && to) {
        const foreignKeys = keysByTable.get(from) ?? [];
        foreignKeys.push({ relationship, to });
        keysByTable.set(from, foreignKeys);
      }
    }
    if (keysByTable.size === 0) {
      return [];
    }
    const up: PhpBlock[] = [];
    const down: PhpBlock[] = [];
    for (const [table, foreignKeys] of keysByTable) {
      const isWritable = (foreignKey: ForeignKey) =>
        !this.isSplitSource(table, foreignKey.relationship) && this.isWritable(foreignKey);
      const inBlueprint = foreignKeys.filter(isWritable);
      const inSql = foreignKeys.filter((foreignKey) => !isWritable(foreignKey));
      if (inBlueprint.length > 0) {
        up.push(this.foreignKeysBlock(table, inBlueprint));
        const dropCalls = inBlueprint.map(
          ({ relationship }) =>
            `$table->dropForeign(${phpText(this.foreignKeyName(relationship))});`,
        );
        down.push(schemaCall("table", tableReference(table, writer), dropCalls));
      }
      up.push(this.foreignKeysInSql(table, inSql));
      down.push(
        inSql.map(({ relationship }) => {
          const name = writer.sql.quoteName(this.foreignKeyName(relationship));
          return databaseStatement(
            `ALTER TABLE ${writer.tableName(table)} DROP CONSTRAINT ${name}`,
          );
        }),
      );
    }
    return [{ name: "add_foreign_keys", comments: this.headerComments(), up, down }];
  }

  private foreignKeyName(relationship: Relationship): string {
    return this.context.names.foreignKeys.get(relationship)?.name ?? "";
  }

  private isWritable({ relationship, to }: ForeignKey): boolean {
    return isForeignKeyWritable(relationship, to, this.context);
  }

  private isSplitSource(table: Table, relationship: Relationship): boolean {
    return (
      isSplitTable(table, this.context.writer) ||
      columnNamesOf(table, relationship.from.column_ids).some(isSplitName)
    );
  }

  private foreignKeysBlock(table: Table, foreignKeys: readonly ForeignKey[]): string[] {
    return schemaCall(
      "table",
      tableReference(table, this.context.writer),
      foreignKeys.map(({ relationship, to }) =>
        foreignKeyCall(relationship, table, to, this.context),
      ),
    );
  }

  private foreignKeysInSql(table: Table, foreignKeys: readonly ForeignKey[]): string[] {
    return foreignKeys.map(({ relationship }) => foreignKeySql(relationship, table, this.context));
  }

  private tableMigration(table: Table): Migration {
    const { writer } = this.context;
    const foreignKeys = this.document.schema.relationships.flatMap((relationship) => {
      const to = writer.tables.get(relationship.to.table_id);
      return relationship.from.table_id === table.id &&
        to &&
        isForeignKey(relationship) &&
        !this.lateForeignKeys.has(relationship)
        ? [{ relationship, to }]
        : [];
    });
    const reference = tableReference(table, writer);
    const isDropInSql =
      isSplitTable(table, writer) || (this.laravel.dropsByNameInText && reference.includes("'"));
    const drop = isDropInSql
      ? databaseStatement(`DROP TABLE IF EXISTS ${writer.tableName(table)}`)
      : `Schema::dropIfExists(${phpText(reference)});`;
    return {
      name: `create_${table.name}_table`,
      comments: [
        ...this.headerComments(),
        ...this.enumComments(table),
        ...this.counterComments(table),
        ...this.relationshipComments(table),
      ],
      up: this.tableBlocks(table, foreignKeys),
      down: [[drop]],
    };
  }

  private tableBlocks(table: Table, foreignKeys: readonly ForeignKey[]): PhpBlock[] {
    if (table.columns.length === 0 && !this.laravel.takesTablesWithoutColumns) {
      const dialectName = dialectDisplayNames[this.document.dialect];
      return [
        [`// This table has no columns, which ${dialectName} does not take, so nothing is created`],
      ];
    }
    const reason = this.reasonForSql(table, foreignKeys);
    return reason === null
      ? this.tableInBlueprint(table, foreignKeys)
      : [[`// ${reason}`, ...this.tableInSql(table)], this.sqlForeignKeys(table, foreignKeys)];
  }

  /** The columns whose enum the database refuses, which are texts. */
  private enumComments({ id }: Table): string[] {
    const { enums } = this.wholeDocument.schema;
    const columns = this.wholeTables.get(id)?.columns ?? [];
    return columns
      .filter((column) => isRefusedEnum(column, enums, this.laravel.sql))
      .map((column) => onOneLine(refusedEnumText(column, this.document.dialect)));
  }

  /** The columns the database does not let count as well. */
  private counterComments({ id }: Table): string[] {
    const wholeTable = this.wholeTables.get(id);
    return wholeTable
      ? refusedCounterTexts(wholeTable, this.document.dialect, this.laravel.sql).map(onOneLine)
      : [];
  }

  /** What the table's file says of its relationships otherwise than the diagram, and why. */
  private relationshipComments(table: Table): string[] {
    const { writer } = this.context;
    return this.wholeDocument.schema.relationships.flatMap((relationship) => {
      const to = this.wholeTables.get(relationship.to.table_id);
      if (relationship.from.table_id !== table.id || !to) {
        return [];
      }
      const isExported = writer.tables.has(to.id);
      if (!isForeignKey(relationship)) {
        return isExported ? [onOneLine(manyToManyText(table, to))] : [];
      }
      const foreignKey = foreignKeyText(relationship, table, to);
      if (!isExported) {
        return [onOneLine(`${foreignKey} is left out, since ${to.name} is not in this export`)];
      }
      return refusedActions(relationship, table, this.laravel.sql).map((action) =>
        onOneLine(refusedActionText(foreignKey, action, this.document.dialect)),
      );
    });
  }

  /** Why the whole table has to be written as SQL, or null when Blueprint makes it. */
  private reasonForSql(table: Table, foreignKeys: readonly ForeignKey[]): string | null {
    const { sql } = this.laravel;
    const isSplit =
      isSplitTable(table, this.context.writer) ||
      table.columns.some((column) => isSplitName(column.name)) ||
      (sql.foreignKeysInTable && !foreignKeys.every((foreignKey) => this.isWritable(foreignKey)));
    if (isSplit) {
      return 'Laravel splits names at ".", "->" and " as ", so this table is written as SQL';
    }
    if (this.hasPlaceholderInTable(table)) {
      return 'PDO takes a "?" for a value to fill in, so this table is written as SQL';
    }
    if (this.laravel.hasIdentity || this.laravel.countsOnlyAsKey) {
      return null;
    }
    const [firstKeyColumn] = primaryKeyColumnIds(table);
    const isCountingOutsideKey = table.columns.some(
      (column) =>
        column.auto_increment &&
        column.id !== firstKeyColumn &&
        (firstKeyColumn !== undefined ||
          column.unique ||
          table.indexes.some(
            ({ parts: [first] }) => first && "column_id" in first && first.column_id === column.id,
          )),
    );
    return isCountingOutsideKey
      ? "A counting column needs its key at once, which Laravel adds later, so this table is written as SQL"
      : null;
  }

  /** Whether Blueprint would send a `?` in a column's default, or in a check that has to stand there. */
  private hasPlaceholderInTable(table: Table): boolean {
    const { sql } = this.laravel;
    const defaults = table.columns.flatMap((column) =>
      column.default ? [sql.defaultValue(column.default)] : [],
    );
    const checks = sql.foreignKeysInTable
      ? [...table.columns.flatMap((column) => column.checks), ...table.checks]
      : [];
    return [...defaults, ...checks.map(({ expression }) => expression)].some(hasPlaceholder);
  }

  private tableInSql(table: Table): string[] {
    return this.context.writer
      .tableStatementList(table)
      .flatMap(({ text, isComment }) =>
        isComment ? phpCommentLines(text.replace(/^-- ?/, "")) : [databaseStatement(text)],
      );
  }

  private sqlForeignKeys(table: Table, foreignKeys: readonly ForeignKey[]): string[] {
    return this.laravel.sql.foreignKeysInTable ? [] : this.foreignKeysInSql(table, foreignKeys);
  }

  private tableInBlueprint(table: Table, foreignKeys: readonly ForeignKey[]): PhpBlock[] {
    const { writer } = this.context;
    const { sql } = this.laravel;
    const checks = this.columnChecks(table);
    const placed = this.placedForeignKeys(table, foreignKeys, checks);
    const columns = this.columnLines(table, placed.onColumns, checks);
    const indexes = table.indexes
      .filter((index) => index.kind !== "primary")
      .map((index) => indexStatements(table, index, this.context));
    const isCommentInSql = !sql.describe && this.laravel.isDefaultTextRaw(table.comment);
    const lines = [
      ...columns.lines,
      ...this.primaryKeyLines(table, columns.hasPrimaryKey),
      ...indexes.flatMap(({ inTable }) => inTable),
      ...placed.inTable.map(({ relationship, to }) =>
        foreignKeyCall(relationship, table, to, this.context),
      ),
      ...(table.comment && !sql.commentLines && !sql.describe && !isCommentInSql
        ? [`$table->comment(${phpText(table.comment)});`]
        : []),
    ];
    const tableName = writer.tableName(table);
    const statements = [
      ...(isCommentInSql ? [`ALTER TABLE ${tableName}${sql.tableOptions(table)}`] : []),
      ...this.primaryKeyRename(table),
      ...(isPrimaryKeyInSql(table, this.laravel)
        ? [`ALTER TABLE ${tableName} ADD ${writer.primaryKeyClause(table)}`]
        : []),
      ...table.columns
        .filter((column) => writer.isUniqueWithNulls(table, column))
        .map((column) => {
          const { name = "" } = this.context.names.uniqueColumns.get(column) ?? {};
          return writer.uniqueColumnIndexStatement(table, column, name);
        }),
      ...(sql.foreignKeysInTable ? [] : this.checkStatements(table)),
    ].map(databaseStatement);
    return [
      [
        ...(table.comment && sql.commentLines ? phpCommentLines(table.comment) : []),
        ...schemaCall("create", tableReference(table, writer), lines),
      ],
      [
        ...statements,
        ...indexes.flatMap(({ after }) => after),
        ...this.commentStatements(table).map(databaseStatement),
      ],
      placed.afterTable.length > 0 ? this.foreignKeysBlock(table, placed.afterTable) : [],
      this.foreignKeysInSql(table, placed.inSql),
    ];
  }

  /** The comments, where Laravel writes none (SQL Server); it makes an index of each unique key. */
  private commentStatements(table: Table): string[] {
    const { writer, names } = this.context;
    const describedKeys = table.indexes
      .filter((index) => index.kind !== "primary" && !writer.isLeftOut(table, index))
      .map((index) => ({
        part: { kind: "index" as const, name: names.indexes.get(index) ?? "" },
        comment: index.comment,
      }));
    return writer.describeStatements(table, describedKeys);
  }

  /**
   * The check clauses each column has to hold where a table takes none later (SQLite): its own and
   * its values', and on the last column the table's.
   */
  private columnChecks(table: Table): Map<Column, string[]> {
    const { writer } = this.context;
    if (!this.laravel.sql.foreignKeysInTable) {
      return new Map();
    }
    const lastColumn = table.columns.at(-1);
    return new Map(
      table.columns.map((column) => [
        column,
        [
          ...column.checks.map((check) => writer.checkClause(check)),
          ...writer.valuesChecks(column),
          ...(column === lastColumn ? table.checks.map((check) => writer.checkClause(check)) : []),
        ],
      ]),
    );
  }

  private checkStatements(table: Table): string[] {
    const { writer } = this.context;
    const clauses = [
      ...table.columns.flatMap((column) => [
        ...column.checks.map((check) => writer.checkClause(check)),
        ...writer.valuesChecks(column),
      ]),
      ...table.checks.map((check) => writer.checkClause(check)),
    ];
    return clauses.map((clause) => `ALTER TABLE ${writer.tableName(table)} ADD ${clause}`);
  }

  private placedForeignKeys(
    table: Table,
    foreignKeys: readonly ForeignKey[],
    checks: Map<Column, string[]>,
  ): PlacedForeignKeys {
    const placed: PlacedForeignKeys = {
      onColumns: new Map(),
      inTable: [],
      afterTable: [],
      inSql: [],
    };
    for (const foreignKey of foreignKeys) {
      const { relationship, to } = foreignKey;
      if (!this.isWritable(foreignKey)) {
        placed.inSql.push(foreignKey);
        continue;
      }
      if (to === table && !this.isKeyThereAtOnce(table, relationship)) {
        placed.afterTable.push(foreignKey);
        continue;
      }
      const [columnId, ...otherColumnIds] = relationship.from.column_ids;
      const column = table.columns.find((candidate) => candidate.id === columnId);
      const toColumnNames = columnNamesOf(to, relationship.to.column_ids);
      const isOnColumn =
        column !== undefined &&
        otherColumnIds.length === 0 &&
        toColumnNames.length === 1 &&
        toColumnNames[0] === "id" &&
        !placed.onColumns.has(column) &&
        isForeignIdColumn(column, this.laravel) &&
        !checks.get(column)?.length;
      if (isOnColumn) {
        placed.onColumns.set(column, foreignKey);
      } else {
        placed.inTable.push(foreignKey);
      }
    }
    return placed;
  }

  /**
   * Whether the key a table's foreign key to itself names is made with the table. Laravel adds the
   * others after the foreign keys, except where all of them stand in the table.
   */
  private isKeyThereAtOnce(table: Table, { to }: Relationship): boolean {
    if (this.laravel.sql.foreignKeysInTable) {
      return true;
    }
    const primaryKey = primaryKeyColumnIds(table);
    const column = table.columns.find((candidate) => candidate.id === primaryKey[0]);
    return (
      column !== undefined &&
      primaryKey.length === 1 &&
      to.column_ids.length === 1 &&
      to.column_ids[0] === column.id &&
      columnStatement(table, column, this.columnContext(table, column)).isPrimaryKey
    );
  }

  private columnContext(table: Table, column: Column): LaravelColumnContext {
    return { laravel: this.laravel, ...this.context.writer.columnContext(table, column) };
  }

  /** The lines of the columns, and whether one of them is the whole primary key already. */
  private columnLines(
    table: Table,
    foreignIds: Map<Column, ForeignKey>,
    checks: Map<Column, string[]>,
  ): { lines: string[]; hasPrimaryKey: boolean } {
    const primaryKey = primaryKeyColumnIds(table);
    const timestamps = timestampsStatement(table, this.laravel);
    const lines: string[] = [];
    let hasPrimaryKey = false;
    for (let position = 0; position < table.columns.length; position++) {
      const column = table.columns[position]!;
      const nextColumn = table.columns[position + 1];
      const hasNextChecks = nextColumn !== undefined && checks.get(nextColumn)?.length;
      if (position === timestamps?.firstPosition && !hasNextChecks) {
        lines.push(timestamps.statement);
        position += 1;
        continue;
      }
      const isWholeKey = primaryKey.length === 1 && primaryKey[0] === column.id;
      const context = {
        ...this.columnContext(table, column),
        checks: checks.get(column) ?? [],
      };
      const isMadeKey = isWholeKey && columnStatement(table, column, context).isPrimaryKey;
      hasPrimaryKey ||= isWholeKey;
      const keyModifiers =
        isWholeKey && !isMadeKey ? this.primaryModifier(table) : this.uniqueModifier(table, column);
      const foreignKey = foreignIds.get(column);
      if (foreignKey) {
        const { relationship, to } = foreignKey;
        lines.push(
          ...columnCommentLines(column, context),
          `$table->foreignId(${phpText(column.name)})${columnModifiers(table, column, context)}` +
            `${keyModifiers}${constrainedCalls(relationship, to, this.context)};`,
        );
      } else {
        lines.push(...columnStatement(table, column, { ...context, keyModifiers }).lines);
      }
    }
    return { lines, hasPrimaryKey };
  }

  private primaryModifier(table: Table): string {
    return isPrimaryKeyInSql(table, this.laravel)
      ? ""
      : `->primary(${this.primaryKeyNameArgument(table)})`;
  }

  /** The key's name for `primary()`, empty when Laravel makes the same one or writes none. */
  private primaryKeyNameArgument(table: Table): string {
    const keyName = this.context.names.primaryKeys.get(table);
    return this.laravel.namesPrimaryKeys && keyName && !keyName.isImplied
      ? phpText(keyName.name)
      : "";
  }

  private uniqueModifier(table: Table, column: Column): string {
    const keyName = this.context.names.uniqueColumns.get(column);
    if (!keyName || this.context.writer.isUniqueWithNulls(table, column)) {
      return "";
    }
    return keyName.isImplied ? "->unique()" : `->unique(${phpText(keyName.name)})`;
  }

  private primaryKeyLines(table: Table, hasPrimaryKey: boolean): string[] {
    const primaryKey = orderedKeyColumnIds(table, this.laravel.sql);
    if (primaryKey.length === 0 || hasPrimaryKey || isPrimaryKeyInSql(table, this.laravel)) {
      return [];
    }
    const name = this.primaryKeyNameArgument(table);
    const keyArguments = [phpNames(columnNamesOf(table, primaryKey)), ...(name ? [name] : [])];
    return [`$table->primary(${keyArguments.join(", ")});`];
  }

  /**
   * The primary key's own name, which Laravel's `primary()` does not write: the database's name for
   * it is changed, where it can be (PostgreSQL).
   */
  private primaryKeyRename(table: Table): string[] {
    const { writer } = this.context;
    const { sql } = this.laravel;
    const name = table.indexes.find((index) => index.kind === "primary")?.name;
    if (!name || !sql.namesPrimaryKeys || sql.foreignKeysInTable || this.laravel.namesPrimaryKeys) {
      return [];
    }
    const databaseName = postgresqlKeyName(table.name);
    return primaryKeyColumnIds(table).length === 0 || name === databaseName
      ? []
      : [
          `ALTER TABLE ${writer.tableName(table)} RENAME CONSTRAINT ${sql.quoteName(databaseName)} TO ${sql.quoteName(name)}`,
        ];
  }
}

/** PostgreSQL's name for a primary key: the table's, cut to leave place in 63 bytes, and `_pkey`. */
function postgresqlKeyName(tableName: string): string {
  const suffix = "_pkey";
  let byteCount = suffix.length;
  let start = "";
  for (const character of tableName) {
    byteCount += new TextEncoder().encode(character).length;
    if (byteCount > 63) {
      break;
    }
    start += character;
  }
  return `${start}${suffix}`;
}

export const laravelExporter: Exporter = {
  format: "laravel",
  write({ document, wholeDocument, exportedAt }) {
    const { dialect } = document;
    const laravel = laravelDialectFor(dialect);
    if (!laravel) {
      throw new CoreFailure("unsupported", `Laravel migrations are not written for ${dialect}`, {
        dialect,
      });
    }
    const migrations = new MigrationWriter(
      documentWithoutRefused(document, laravel.sql),
      wholeDocument,
      laravel,
    ).migrations();
    return {
      filename: exportFileName(document.name, "-laravel-migrations.zip"),
      mime: zipMimeType,
      content: migrationFiles(migrations, exportedAt),
    };
  },
};
