// The SQL DDL importer (IM-05, IM-06, IM-07; MySQL, MariaDB, PostgreSQL, SQLite and SQL Server). It splits the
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
 * Dialects the SQL importer reads, and the rules each is read with. The website's
 * facts test reads it.
 */
export const flavorOfDialect: Record<Dialect, SqlFlavor> = {
  mysql: "mysql",
  mariadb: "mysql",
  postgresql: "postgresql",
  sqlite: "sqlite",
  sqlserver: "sqlserver",
};

const engineOption = /\bENGINE\s*=/i;
const autoIncrementWord = /\bAUTO_INCREMENT\b/i;
const mysqlDumpHeader = /mysqldump|MariaDB dump/i;
const mysqlVersionComment = /\/\*!\d+/;
const mariadbVersionComment = /\/\*M!\d+/;
const postgresqlDumpHeader = /PostgreSQL database dump|pg_dump/i;
const castToType = /::[a-z]/i;
const createTypeWords = /\bCREATE TYPE\b/i;
const ownerToWords = /\bOWNER TO\b/i;
const nextvalCall = /\bnextval\(/i;
/** PostgreSQL writes `GENERATED ALWAYS AS IDENTITY (...)`, SQL Server the word alone. */
const identityCall = /(?<!\bAS\s+)\bIDENTITY\s*\(/i;
const nonclusteredWord = /\bNONCLUSTERED\b/i;
const extendedPropertyCall = /\bsp_addextendedproperty\b/i;
const sessionOption = /\bSET (ANSI_NULLS|QUOTED_IDENTIFIER)\b/i;

/** Signs of each dialect in a dump; the dialect with more signs wins (IM-02.1). */
const dialectSigns: Record<"mysql" | "postgresql" | "sqlserver", RegExp[]> = {
  mysql: [
    /`/,
    engineOption,
    autoIncrementWord,
    mysqlDumpHeader,
    mysqlVersionComment,
    /\bUNSIGNED\b/i,
    /\bDEFAULT CHARSET\b/i,
    /\b(TINYINT|MEDIUMINT|MEDIUMTEXT|LONGTEXT|TINYTEXT|DATETIME)\b/i,
    /\bLOCK TABLES\b/i,
  ],
  postgresql: [
    postgresqlDumpHeader,
    /\b(BIG|SMALL)?SERIAL\b/i,
    castToType,
    createTypeWords,
    /\bCOMMENT ON (TABLE|COLUMN)\b/i,
    ownerToWords,
    /\bsearch_path\b/i,
    /\bcharacter varying\b/i,
    /\btime(stamp)? with(out)? time zone\b/i,
    /\b(JSONB|BYTEA|TIMESTAMPTZ|UUID)\b/i,
    nextvalCall,
    /\bGENERATED (ALWAYS|BY DEFAULT) AS IDENTITY\b/i,
  ],
  sqlserver: [
    /\bNVARCHAR\b/i,
    identityCall,
    // A `GO` line
    /^[ \t]*GO([ \t]+\d+)?[ \t]*(\r?$|--|\/\*)/im,
    // A name in brackets
    /(\bCREATE\s+TABLE\s+|\.)\[[a-z_]/i,
    /\bUNIQUEIDENTIFIER\b/i,
    /\bDATETIME2\b/i,
    nonclusteredWord,
    sessionOption,
    extendedPropertyCall,
  ],
};

/**
 * Signs a script of SQL Server never holds, so MySQL's or PostgreSQL's SQL with as many of its signs
 * (`NVARCHAR` is MySQL's too) keeps its dialect. `DATETIME` and `::` are not among them.
 */
const neverSqlserverSigns: RegExp[] = [
  /`/,
  engineOption,
  autoIncrementWord,
  mysqlDumpHeader,
  mysqlVersionComment,
  mariadbVersionComment,
  postgresqlDumpHeader,
  nextvalCall,
];

/** Signs that MySQL style SQL comes from MariaDB: its dump header, comments and server version. */
const mariadbSigns: RegExp[] = [/MariaDB dump/i, mariadbVersionComment, /\d-MariaDB\b/i];

/** Signs only SQLite's SQL has (DB-10.7); every `.dump` starts with a `PRAGMA`. */
const sqliteSigns: RegExp[] = [
  /\bAUTOINCREMENT\b/i,
  /\bWITHOUT\s+ROWID\b/i,
  /\)\s*STRICT\s*([;,]|$)/i,
  /\bsqlite_sequence\b/i,
  /\bPRAGMA\s+\w/i,
];

/**
 * Signs SQLite's SQL never holds, so a dump of another database whose rows only name one of
 * SQLite's signs keeps its dialect. Backticks, `DATETIME`, `UNSIGNED` and `UUID` are not among them.
 */
const neverSqliteSigns: RegExp[] = [
  engineOption,
  autoIncrementWord,
  mysqlDumpHeader,
  mysqlVersionComment,
  mariadbVersionComment,
  postgresqlDumpHeader,
  castToType,
  createTypeWords,
  ownerToWords,
  nextvalCall,
  identityCall,
  nonclusteredWord,
  extendedPropertyCall,
  sessionOption,
];

/**
 * The dialect the SQL looks like, or null when it shows as many signs of each. One of SQLite's signs
 * is enough, unless the text holds something SQLite's SQL never does (DB-10.7). SQL Server needs as
 * many signs as the others, or more when the text holds something of theirs (DB-15.6). A MariaDB sign
 * makes it MariaDB unless PostgreSQL has more signs than MySQL; a tie is MariaDB's too, since
 * `uuid` is also a PostgreSQL sign (DB-02.3).
 */
export function detectSqlDialect(text: string): Dialect | null {
  const sample = text.length > 200_000 ? text.slice(0, 200_000) : text;
  const hasAny = (signs: RegExp[]) => signs.some((sign) => sign.test(sample));
  if (hasAny(sqliteSigns) && !hasAny(neverSqliteSigns)) {
    return "sqlite";
  }
  const score = (flavor: keyof typeof dialectSigns) =>
    dialectSigns[flavor].filter((sign) => sign.test(sample)).length;
  const mysql = score("mysql");
  const postgresql = score("postgresql");
  const sqlserver = score("sqlserver");
  const others = Math.max(mysql, postgresql);
  if (
    sqlserver > others ||
    (sqlserver > 0 && sqlserver === others && !hasAny(neverSqlserverSigns))
  ) {
    return "sqlserver";
  }
  if (mysql >= postgresql && hasAny(mariadbSigns)) {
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
  return chosen ?? detectSqlDialect(text) ?? diagramDialect ?? "mysql";
}

export const sqlImporter: Importer = {
  format: "sql",
  detects: (text) =>
    /\b(CREATE\s+(\w+\s+)*(TABLE|TYPE|INDEX|SCHEMA)|ALTER\s+TABLE|INSERT\s+INTO)\b/i.test(
      text.length > 200_000 ? text.slice(0, 200_000) : text,
    ),
  async parse({ text, dialect: chosen, diagramDialect }, job) {
    const dialect = importDialect(text, chosen, diagramDialect);
    const flavor = flavorOfDialect[dialect];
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
      outside_foreign_keys: builder.outsideForeignKeys,
    };
  },
};
