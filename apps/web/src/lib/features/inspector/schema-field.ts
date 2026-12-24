// What the Schema field shows (DB-09.1), the same values from the editor and the design preview.

/** A schema of the diagram outside the default one. */
export type ListedSchema = { id: string; name: string; tableCount: number };

/** Where the selected tables are. */
export type ChosenSchema =
  { kind: "default" } | { kind: "schema"; id: string } | { kind: "several" };

/** Why a change was refused, or null when it was made. */
export type SchemaChangeOutcome = string | null | Promise<string | null>;

/** The schema all the tables are in, from the schema name each one shows (null for the default). */
export function chosenSchemaOf(
  shownNames: readonly (string | null)[],
  schemas: readonly ListedSchema[],
): ChosenSchema | undefined {
  const [name, ...otherNames] = new Set(shownNames);
  if (otherNames.length > 0) {
    return { kind: "several" };
  }
  if (name === null || name === undefined) {
    return { kind: "default" };
  }
  const schema = schemas.find((listed) => listed.name === name);
  return schema && { kind: "schema", id: schema.id };
}
