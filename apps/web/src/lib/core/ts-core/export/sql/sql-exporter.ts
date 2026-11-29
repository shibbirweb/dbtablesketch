// SQL export (EX-02; Phase 1: MySQL and PostgreSQL), in the diagram's own dialect, since types
// are written as they are in the diagram. Options: `include_records` writes the sample rows as
// `INSERT` statements (06-data-model.md, Records).
import type { Dialect } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../../core-failure";
import { exportFileName } from "../export-file-name";
import type { Exporter } from "../exporter";
import { mysqlDialect } from "./mysql-dialect";
import { postgresqlDialect } from "./postgresql-dialect";
import type { SqlDialect } from "./sql-dialect";
import { writeSql } from "./write-sql";

/** The dialects SQL export writes; a new dialect is a new entry here. */
export const sqlDialects: readonly SqlDialect[] = [mysqlDialect, postgresqlDialect];

function sqlDialectFor(dialect: Dialect): SqlDialect {
  const sql = sqlDialects.find((candidate) => candidate.dialects.includes(dialect));
  if (!sql) {
    throw new CoreFailure(
      "unsupported",
      `SQL export writes MySQL, MariaDB and PostgreSQL for now, not ${dialect}`,
      {
        dialect,
      },
    );
  }
  return sql;
}

export const sqlExporter: Exporter = {
  format: "sql",
  write({ document, options }) {
    const includeRecords = options.include_records ?? false;
    if (typeof includeRecords !== "boolean") {
      throw new CoreFailure("invalid_request", "include_records must be true or false");
    }
    return {
      filename: exportFileName(document.name, ".sql"),
      mime: "application/sql",
      text: writeSql(document, sqlDialectFor(document.dialect), includeRecords),
    };
  },
};
