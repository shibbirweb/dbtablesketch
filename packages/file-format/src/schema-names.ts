// How each dialect names its schemas (DB-09): the default schema, which a diagram writes as no
// schema, and which two names are the same schema. The TypeScript core and compare mode, which
// names the tables of two diagram files, both read it.
import type { Diagram, Dialect, Id, Table } from "@dbtablesketch/core-protocol";

const defaultSchemaNames: Partial<Record<Dialect, string>> = {
  postgresql: "public",
  sqlserver: "dbo",
};

/** The schema a table without one is in, or undefined in a dialect without schemas. */
export function defaultSchemaName(dialect: Dialect): string | undefined {
  return defaultSchemaNames[dialect];
}

/** Whether tables of the dialect live in schemas. */
export function hasSchemas(dialect: Dialect): boolean {
  return defaultSchemaName(dialect) !== undefined;
}

/**
 * Two names with the same key are one schema: `"Core"` and `core` are two in PostgreSQL, the other
 * dialects compare them without case.
 */
export function schemaNameKey(dialect: Dialect, name: string): string {
  return dialect === "postgresql" ? name.trim() : name.trim().toLowerCase();
}

export function isDefaultSchemaName(dialect: Dialect, name: string): boolean {
  return defaultSchemaName(dialect) === schemaNameKey(dialect, name);
}

/**
 * The name key of each schema by its id, empty for one named as the default schema (another
 * dialect's diagram can have it).
 */
export function schemaKeysById(
  dialect: Dialect,
  schemas: readonly { id: Id; name: string }[],
): Map<Id, string> {
  return new Map(
    schemas.map(({ id, name }) => [
      id,
      isDefaultSchemaName(dialect, name) ? "" : schemaNameKey(dialect, name),
    ]),
  );
}

/**
 * The schema people see before the name of a table in it: null in the default schema and in a
 * dialect without schemas (DB-09.3, DB-09.7).
 */
export function shownSchemaName({ dialect, schema }: Diagram, schemaId: Id | null): string | null {
  if (schemaId === null || !hasSchemas(dialect)) {
    return null;
  }
  const name = schema.schemas.find((namespace) => namespace.id === schemaId)?.name;
  return name === undefined || isDefaultSchemaName(dialect, name) ? null : name;
}

/** A table's name as messages write it, with its schema when people see one: `core.users`. */
export function shownTableName(document: Diagram, table: Table): string {
  const schemaName = shownSchemaName(document, table.schema_id);
  return schemaName === null ? table.name : `${schemaName}.${table.name}`;
}

/**
 * The names of the schemas outside the default one by id, none in a dialect without schemas: what
 * people see before a table's name.
 */
export function shownSchemaNames({ dialect, schema }: Diagram): Map<Id, string> {
  return new Map(
    schema.schemas
      .filter(({ name }) => hasSchemas(dialect) && !isDefaultSchemaName(dialect, name))
      .map(({ id, name }) => [id, name]),
  );
}
