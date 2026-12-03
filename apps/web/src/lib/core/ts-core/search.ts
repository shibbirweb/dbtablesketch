// Fuzzy search over table and column names (09-core-interface.md, `search`): exact names first,
// then names that start with the query, contain it, or hold its letters in order. A query with a
// dot, such as `users.em`, matches columns by table and column name. The `contains` match keeps
// only names that hold the query as written, ignoring case (the Tables list search, NV-07).
import type { Diagram, Id, RequestResult } from "@dbtablesketch/core-protocol";

type SearchMatch = RequestResult<"search">["matches"][number];
type SearchMatchRule = "fuzzy" | "contains";

/** How well `text` matches `query` (both lower case), from 0 (no match) to 1 (the same). */
export function matchScore(query: string, text: string): number {
  if (query.length === 0) {
    return 0;
  }
  if (text === query) {
    return 1;
  }
  const lengthPenalty = Math.min(0.09, (text.length - query.length) / 1000);
  if (text.startsWith(query)) {
    return 0.9 - lengthPenalty;
  }
  const position = text.indexOf(query);
  if (position >= 0) {
    return 0.7 - lengthPenalty - Math.min(0.05, position / 1000);
  }
  let searchFrom = 0;
  let gaps = 0;
  for (const letter of query) {
    const found = text.indexOf(letter, searchFrom);
    if (found < 0) {
      return 0;
    }
    gaps += found - searchFrom;
    searchFrom = found + 1;
  }
  return Math.max(0.05, 0.4 - gaps / 100 - lengthPenalty);
}

export function searchDocument(
  document: Diagram,
  query: string,
  limit: number,
  matchRule: SearchMatchRule = "fuzzy",
): SearchMatch[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length === 0 || limit <= 0) {
    return [];
  }
  const isContainsOnly = matchRule === "contains";
  const nameScore = (text: string): number =>
    isContainsOnly && !text.includes(normalized) ? 0 : matchScore(normalized, text);
  const [tablePart, columnPart] =
    !isContainsOnly && normalized.includes(".")
      ? [
          normalized.slice(0, normalized.indexOf(".")),
          normalized.slice(normalized.indexOf(".") + 1),
        ]
      : [null, null];
  const matches: SearchMatch[] = [];
  const add = (kind: "table" | "column", id: Id, tableId: Id, name: string, score: number) => {
    if (score > 0) {
      matches.push({ kind, id, table_id: tableId, name, score: Math.round(score * 1000) / 1000 });
    }
  };
  for (const table of document.schema.tables) {
    const tableName = table.name.toLowerCase();
    if (tablePart !== null && columnPart !== null) {
      const tableScore = matchScore(tablePart, tableName);
      if (tableScore === 0) {
        continue;
      }
      for (const column of table.columns) {
        const columnScore =
          columnPart.length === 0 ? 0.5 : matchScore(columnPart, column.name.toLowerCase());
        add(
          "column",
          column.id,
          table.id,
          column.name,
          ((tableScore + columnScore) / 2) * (columnScore > 0 ? 1 : 0),
        );
      }
      continue;
    }
    add("table", table.id, table.id, table.name, nameScore(tableName));
    for (const column of table.columns) {
      // A column ranks just below a table with the same score, so tables lead.
      add("column", column.id, table.id, column.name, nameScore(column.name.toLowerCase()) * 0.98);
    }
  }
  matches.sort(
    (first, second) =>
      second.score - first.score ||
      first.name.localeCompare(second.name) ||
      first.id.localeCompare(second.id),
  );
  return matches.slice(0, limit);
}
