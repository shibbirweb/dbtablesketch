// The type catalog registry (06-data-model.md, Type catalog): one list per dialect. A new
// dialect's catalog is a new entry here.
import type { CatalogType, ColumnType, Dialect, TypeCatalog } from "@dbtablesketch/core-protocol";

import { mariadbCatalog } from "./mariadb-types";
import { mysqlCatalog } from "./mysql-types";
import { postgresqlCatalog } from "./postgresql-types";
import { sqliteCatalog } from "./sqlite-types";
import { sqlserverCatalog } from "./sqlserver-types";

const catalogs: Record<Dialect, Omit<TypeCatalog, "dialect">> = {
  mysql: mysqlCatalog,
  mariadb: mariadbCatalog,
  postgresql: postgresqlCatalog,
  sqlserver: sqlserverCatalog,
  sqlite: sqliteCatalog,
};

/** Dialects that take any type name and read it by its affinity (DB-10.3). */
const dialectsWithAnyTypeName: readonly Dialect[] = ["sqlite"];

export function typeCatalog(dialect: Dialect): TypeCatalog {
  const catalog = catalogs[dialect];
  return {
    dialect,
    types: structuredClone(catalog.types),
    functions: [...catalog.functions],
  };
}

/** Whether the dialect takes any type name, reading only its affinity. */
export function takesAnyTypeName(dialect: Dialect): boolean {
  return dialectsWithAnyTypeName.includes(dialect);
}

/** The catalog type a name means, by its name or an alias, ignoring case and extra spaces. */
export function findCatalogType(dialect: Dialect, typeName: string): CatalogType | undefined {
  const wanted = typeName.trim().toLowerCase().replace(/\s+/g, " ");
  return catalogs[dialect].types.find(
    (candidate) => candidate.name === wanted || candidate.aliases.includes(wanted),
  );
}

/**
 * Whether a column type is known: a named enum, a catalog type by name or alias, or any type of a
 * dialect that takes any name.
 */
export function isKnownType(dialect: Dialect, type: ColumnType): boolean {
  return (
    "enum_id" in type ||
    takesAnyTypeName(dialect) ||
    findCatalogType(dialect, type.name) !== undefined
  );
}
