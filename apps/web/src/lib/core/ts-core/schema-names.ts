// How each dialect names its schemas (DB-09): the default schema, which a diagram writes as no
// schema, and which two names are the same schema.
import type { Diagram, Dialect, Id } from "@dbtablesketch/core-protocol";

import { nameKey } from "./validation/validation-rule";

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
  return dialect === "postgresql" ? name.trim() : nameKey(name);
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
