// SQL export (EX-02, DB-10, DB-11: MySQL, MariaDB, PostgreSQL and SQLite), in the diagram's own
// dialect, since types are written as they are in the diagram. Options (09-core-interface.md,
// Export): `include_records` writes the sample rows as `INSERT` statements (06-data-model.md,
// Records), `include_drop_statements` drops the tables and enum types first, `include_comments` (on
// by default) keeps the table and column comments, in SQLite the index comments too, and
// `wrap_in_transaction` puts the script inside `BEGIN;` and `COMMIT;` where the dialect runs DDL in
// a transaction.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../../core-failure";
import { exportFileName } from "../export-file-name";
import type { Exporter } from "../exporter";
import { mariadbDialect } from "./mariadb-dialect";
import { mysqlDialect } from "./mysql-dialect";
import { postgresqlDialect } from "./postgresql-dialect";
import type { SqlDialect } from "./sql-dialect";
import { sqliteDialect } from "./sqlite-dialect";
import { writeSql, type SqlWriteOptions } from "./write-sql";

/** The dialects SQL export writes; a new dialect is a new entry here. */
export const sqlDialects: readonly SqlDialect[] = [
  mysqlDialect,
  mariadbDialect,
  postgresqlDialect,
  sqliteDialect,
];

function sqlDialectFor(dialect: Dialect): SqlDialect {
  const sql = sqlDialects.find((candidate) => candidate.dialects.includes(dialect));
  if (!sql) {
    throw new CoreFailure(
      "unsupported",
      `SQL export writes MySQL, MariaDB, PostgreSQL and SQLite for now, not ${dialect}`,
      {
        dialect,
      },
    );
  }
  return sql;
}

function booleanOption(options: Record<string, unknown>, name: string, fallback: boolean): boolean {
  const value = options[name] ?? fallback;
  if (typeof value !== "boolean") {
    throw new CoreFailure("invalid_request", `${name} must be true or false`);
  }
  return value;
}

/** The dialect's name as the messages write it. */
const dialectDisplayNames: Record<Dialect, string> = {
  mysql: "MySQL",
  mariadb: "MariaDB",
  postgresql: "PostgreSQL",
  sqlserver: "SQL Server",
  sqlite: "SQLite",
};

export const sqlExporter: Exporter = {
  format: "sql",
  write({ document, options }) {
    const writeOptions: SqlWriteOptions = {
      includeRecords: booleanOption(options, "include_records", false),
      includeDropStatements: booleanOption(options, "include_drop_statements", false),
      includeComments: booleanOption(options, "include_comments", true),
      wrapInTransaction: booleanOption(options, "wrap_in_transaction", false),
    };
    const sql = sqlDialectFor(document.dialect);
    if (writeOptions.wrapInTransaction && !sql.hasTransactionalDdl) {
      throw new CoreFailure(
        "invalid_request",
        `${dialectDisplayNames[document.dialect]} cannot run DDL inside a transaction`,
      );
    }
    return {
      filename: exportFileName(document.name, ".sql"),
      mime: "application/sql",
      text: writeSql(document, sql, writeOptions),
    };
  },
};
