// What a search reads of a table's name in the design preview, as the core's `search` does: the
// schema before it counts only in a search with a dot (`core.`, `core.users`, DB-09.3), so `core`
// alone does not list every column of the schema.
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import type { SampleTable } from "./sample-schema.ts";

/** The name in lower case, with its schema when the search has a dot. */
export function searchedNameOf(
  diagram: PreviewDiagram,
  table: SampleTable,
  search: string,
): string {
  const name = search.includes(".") ? diagram.shownNameOf(table) : table.name;
  return name.toLowerCase();
}
