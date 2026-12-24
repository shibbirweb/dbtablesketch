// Foreign keys of an import that go to a table on the canvas (IM-13). The parse leaves the ones
// whose table is not in the input open (`outside_foreign_keys`); here they are looked up by name in
// the diagram: once for the import log and again when the import is applied, since the diagram can
// change between the two.
import type { Diagram, Id, Relationship, Table } from "@dbtablesketch/core-protocol";

import { schemaKeysById, schemaNameKey } from "../schema-names";
import { nameKey } from "../validation/validation-rule";
import { missingTableMessage, relationshipBetween } from "./foreign-key-columns";
import type { ImportedForeignKey, ImportWarning, ParsedImport } from "./importer";
import { flavorOfDialect } from "./sql/sql-importer";
import { isDefaultSchema } from "./sql/sql-statements";

export type LinksToDiagram = {
  /** The relationships: `from` has the parsed ids, `to` the diagram's. */
  links: Relationship[];
  /** One log line for each foreign key: linked to a table on the canvas, or why not. */
  warnings: ImportWarning[];
};

/** The diagram's tables by name, so no foreign key searches them. */
class TablesByName {
  /** By table name, then by schema name; the diagram's own schema is the empty name. */
  private readonly tables = new Map<string, Map<string, Table>>();

  constructor(
    private readonly document: Diagram,
    leaveOut: ReadonlySet<Id>,
  ) {
    const schemaKeys = schemaKeysById(document.dialect, document.schema.schemas);
    for (const table of document.schema.tables) {
      if (leaveOut.has(table.id)) {
        continue;
      }
      const schemaKey = table.schema_id ? (schemaKeys.get(table.schema_id) ?? "") : "";
      const key = nameKey(table.name);
      const sameName = this.tables.get(key) ?? new Map<string, Table>();
      this.tables.set(key, sameName);
      if (!sameName.has(schemaKey)) {
        sameName.set(schemaKey, table);
      }
    }
  }

  /**
   * The tables a written name can mean: the one of its schema; without a schema the one of the
   * diagram's own schema, else every table of that name.
   */
  find(foreignKey: ImportedForeignKey, isOwnSchema: (schemaName: string) => boolean): Table[] {
    const sameName = this.tables.get(nameKey(foreignKey.to_table)) ?? new Map<string, Table>();
    const own = sameName.get("");
    if (foreignKey.to_schema === null) {
      return own ? [own] : [...sameName.values()];
    }
    const table =
      (isOwnSchema(foreignKey.to_schema) ? own : undefined) ??
      sameName.get(schemaNameKey(this.document.dialect, foreignKey.to_schema));
    return table ? [table] : [];
  }
}

/** Finds the tables on the canvas the import's open foreign keys go to, without `leaveOut`. */
export function linksToDiagram(
  document: Diagram,
  parsed: ParsedImport,
  leaveOut: ReadonlySet<Id> = new Set(),
): LinksToDiagram {
  const links: Relationship[] = [];
  const warnings: ImportWarning[] = [];
  if (parsed.outside_foreign_keys.length === 0) {
    return { links, warnings };
  }
  const flavor = flavorOfDialect[parsed.dialect];
  const isOwnSchema = (schemaName: string) => isDefaultSchema(flavor, schemaName);
  const diagramTables = new TablesByName(document, leaveOut);
  const importedTables = new Map(parsed.payload.schema.tables.map((table) => [table.id, table]));
  const seen = new Set<string>();
  for (const foreignKey of parsed.outside_foreign_keys) {
    const from = importedTables.get(foreignKey.from_table_id);
    if (!from) {
      continue;
    }
    const warn = (message: string) => warnings.push({ line: foreignKey.line, message });
    const what = `Foreign key on ${from.name}`;
    const [target, ...others] = diagramTables.find(foreignKey, isOwnSchema);
    if (!target) {
      warn(missingTableMessage(what, foreignKey.to_schema, foreignKey.to_table));
      continue;
    }
    if (others.length > 0) {
      warn(
        `${what} refers to table ${foreignKey.to_table}, which is on the canvas in ${others.length + 1} schemas; it was not imported`,
      );
      continue;
    }
    const found = relationshipBetween(from, target, foreignKey);
    if ("problem" in found) {
      warn(found.problem);
      continue;
    }
    // The same foreign key written twice (IM-07.1) is imported once.
    const key = JSON.stringify([found.relationship.from, found.relationship.to]);
    if (!seen.has(key)) {
      seen.add(key);
      links.push({ id: `link-${links.length + 1}`, ...found.relationship });
      warn(`Foreign key from ${from.name} to ${target.name} links to the table on the canvas`);
    }
  }
  return { links, warnings };
}
