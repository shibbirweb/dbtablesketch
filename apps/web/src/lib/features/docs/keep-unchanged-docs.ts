// What a newer save left as it was keeps its objects, so the docs that are open draw only what
// changed (DC-01.4): most saves of a large diagram change one table, or only where tables are.
import type { DocsDescription, DocsTable } from "./docs-description.ts";

/** Whether two pieces of a description, which is plain data, say the same. */
function isSame(one: unknown, other: unknown): boolean {
  if (one === other) {
    return true;
  }
  if (typeof one !== "object" || typeof other !== "object" || one === null || other === null) {
    return false;
  }
  if (Array.isArray(one) || Array.isArray(other)) {
    return (
      Array.isArray(one) &&
      Array.isArray(other) &&
      one.length === other.length &&
      one.every((value, position) => isSame(value, other[position]))
    );
  }
  const keys = Object.keys(one);
  return (
    keys.length === Object.keys(other).length &&
    keys.every((key) =>
      isSame((one as Record<string, unknown>)[key], (other as Record<string, unknown>)[key]),
    )
  );
}

/** The newer description, with every table, or all of it, that says the same as before kept. */
export function keepUnchangedDocs(
  shown: DocsDescription | null,
  newer: DocsDescription,
): DocsDescription {
  if (shown === null) {
    return newer;
  }
  const shownTables = new Map(shown.tables.map((table) => [table.id, table]));
  const keptTables = new Map(
    newer.tables.map((table) => {
      const shownTable = shownTables.get(table.id);
      return [
        table.id,
        shownTable !== undefined && isSame(shownTable, table) ? shownTable : table,
      ] as const;
    }),
  );
  const keep = (tables: readonly DocsTable[]) => tables.map(({ id }) => keptTables.get(id)!);
  const kept: DocsDescription = {
    ...newer,
    tables: keep(newer.tables),
    sections: newer.sections.map((section) => ({
      ...section,
      groups: section.groups.map((group) => ({ ...group, tables: keep(group.tables) })),
    })),
  };
  return isSame(shown, kept) ? shown : kept;
}
