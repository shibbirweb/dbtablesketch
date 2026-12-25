// What a newer save left as it was keeps its objects, so the docs that are open draw only what
// changed (DC-01.4): most saves of a large diagram change one table, or only where tables are.
import { nextTask } from "#lib/state/next-task.ts";

import type { DocsDescription, DocsTable } from "./docs-description.ts";

/** The most tables a task compares, so that a page that is open never waits long. */
const tablesPerTask = 500;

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

/**
 * The newer description, with every table, or all of it, that says the same as before kept. A large
 * diagram is compared in several tasks.
 */
export async function keepUnchangedDocs(
  shown: DocsDescription | null,
  newer: DocsDescription,
): Promise<DocsDescription> {
  if (shown === null) {
    return newer;
  }
  const shownTables = new Map(shown.tables.map((table) => [table.id, table]));
  const keptTables = new Map<string, DocsTable>();
  for (const [position, table] of newer.tables.entries()) {
    if (position > 0 && position % tablesPerTask === 0) {
      await nextTask();
    }
    const shownTable = shownTables.get(table.id);
    const isKept = shownTable !== undefined && isSame(shownTable, table);
    keptTables.set(table.id, isKept ? shownTable : table);
  }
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
