// The SQL DDL importer (IM-05, IM-06, IM-07; Phase 1: MySQL and PostgreSQL). It splits the
// input into statements, reads each with the first matching statement kind, and lists what it
// passed over in the import log (IM-04). The dialect is the user's choice, or detected (IM-02).
import type { Dialect } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../../core-failure";
import type { Importer } from "../importer";
import { SqlSchemaBuilder } from "./sql-schema-builder";
import { splitStatements, type SqlFlavor } from "./sql-statements";
import { statementKinds, statementSummary } from "./statement-kinds";
import { TokenReader } from "./token-reader";

/**
 * Dialects the SQL importer reads in Phase 1, and the rules each is read with. The website's
 * facts test reads it.
 */
export const flavorOfDialect: Partial<Record<Dialect, SqlFlavor>> = {
  mysql: "mysql",
  mariadb: "mysql",
  postgresql: "postgresql",
};

/** Signs of each dialect in a dump; the dialect with more signs wins (IM-02.1). */
const dialectSigns: Record<SqlFlavor, RegExp[]> = {
  mysql: [
    /`/,
    /\bENGINE\s*=/i,
    /\bAUTO_INCREMENT\b/i,
    /mysqldump|MariaDB dump/i,
    /\/\*!\d+/,
    /\bUNSIGNED\b/i,
    /\bDEFAULT CHARSET\b/i,
    /\b(TINYINT|MEDIUMINT|MEDIUMTEXT|LONGTEXT|TINYTEXT|DATETIME)\b/i,
    /\bLOCK TABLES\b/i,
  ],
  postgresql: [
    /PostgreSQL database dump|pg_dump/i,
    /\b(BIG|SMALL)?SERIAL\b/i,
    /::[a-z]/i,
    /\bCREATE TYPE\b/i,
    /\bCOMMENT ON (TABLE|COLUMN)\b/i,
    /\bOWNER TO\b/i,
    /\bsearch_path\b/i,
    /\bcharacter varying\b/i,
    /\btime(stamp)? with(out)? time zone\b/i,
    /\b(JSONB|BYTEA|TIMESTAMPTZ|UUID)\b/i,
    /\bnextval\(/i,
    /\bGENERATED (ALWAYS|BY DEFAULT) AS IDENTITY\b/i,
  ],
};

/** Signs that MySQL style SQL comes from MariaDB: its dump header, comments and server version. */
const mariadbSigns: RegExp[] = [/MariaDB dump/i, /\/\*M!\d+/, /\d-MariaDB\b/i];

/**
 * The dialect the SQL looks like, or null when it shows as many signs of each. A MariaDB sign
 * makes it MariaDB unless PostgreSQL has more signs than MySQL; a tie is MariaDB's too, since
 * `uuid` is also a PostgreSQL sign (DB-02.3).
 */
export function detectSqlDialect(text: string): "mysql" | "mariadb" | "postgresql" | null {
  const sample = text.length > 200_000 ? text.slice(0, 200_000) : text;
  const score = (flavor: SqlFlavor) =>
    dialectSigns[flavor].filter((sign) => sign.test(sample)).length;
  const mysql = score("mysql");
  const postgresql = score("postgresql");
  if (mysql >= postgresql && mariadbSigns.some((sign) => sign.test(sample))) {
    return "mariadb";
  }
  if (mysql === postgresql) {
    return null;
  }
  return mysql > postgresql ? "mysql" : "postgresql";
}

/** The dialect to read with: the user's choice, then detection, then the diagram's dialect. */
function importDialect(
  text: string,
  chosen: Dialect | null,
  diagramDialect: Dialect | null,
): Dialect {
  const dialect = chosen ?? detectSqlDialect(text) ?? diagramDialect ?? "mysql";
  if (!flavorOfDialect[dialect]) {
    if (chosen) {
      throw new CoreFailure(
        "unsupported",
        `SQL import reads MySQL, MariaDB and PostgreSQL for now, not ${dialect}`,
        { dialect },
      );
    }
    return "mysql";
  }
  return dialect;
}

export const sqlImporter: Importer = {
  format: "sql",
  detects: (text) =>
    /\b(CREATE\s+(\w+\s+)*(TABLE|TYPE|INDEX|SCHEMA)|ALTER\s+TABLE|INSERT\s+INTO)\b/i.test(
      text.length > 200_000 ? text.slice(0, 200_000) : text,
    ),
  async parse({ text, dialect: chosen, diagramDialect }, job) {
    const dialect = importDialect(text, chosen, diagramDialect);
    const flavor = flavorOfDialect[dialect]!;
    const statements = splitStatements(text, flavor);
    const builder = new SqlSchemaBuilder(flavor);
    for (const [index, statement] of statements.entries()) {
      await job.reportWhenDue(index, statements.length);
      const reader = new TokenReader(statement.tokens, flavor, text);
      const kind = statementKinds.find((candidate) => candidate.matches(reader))!;
      try {
        kind.read(reader, builder, statement);
      } catch (error) {
        if (error instanceof CoreFailure) {
          throw error;
        }
        builder.warn(
          statement.line,
          `This statement could not be read (${error instanceof Error ? error.message : String(error)})`,
        );
        builder.skip(
          statement.line,
          statementSummary(new TokenReader(statement.tokens, flavor, text)),
        );
      }
    }
    return {
      format: "sql",
      dialect,
      payload: builder.build(dialect),
      warnings: builder.warnings,
      skipped: builder.skipped,
    };
  },
};
