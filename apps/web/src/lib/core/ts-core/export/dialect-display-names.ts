// The dialects' names as people write them, in the exports' messages and texts.
import type { Dialect } from "@dbtablesketch/core-protocol";

export const dialectDisplayNames: Record<Dialect, string> = {
  mysql: "MySQL",
  mariadb: "MariaDB",
  postgresql: "PostgreSQL",
  sqlserver: "SQL Server",
  sqlite: "SQLite",
};
