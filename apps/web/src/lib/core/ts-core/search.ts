// Fuzzy search over table and column names (09-core-interface.md, `search`): exact names first,
// then names that start with the query, contain it, or hold its letters in order. A query with a
// dot, such as `users.em`, matches columns by table and column name. The `contains` match keeps
// only names that hold the query as written, ignoring case (the Tables list search, NV-07). The
// `qualified` match lists tables whose name contains the query and columns whose `table.column`
// contains it, in diagram order (the command palette, NV-03). Where a table is outside the default
// schema, a query with a dot also reads its name with the schema before it, such as `core.users`
// (DB-09.3).
import type {
  Diagram,
  Id,
  RequestPayload,
  RequestResult,
  Table,
} from "@dbtablesketch/core-protocol";
import { columnTypeText } from "./column-type-text";
import { shownSchemaNames } from "./schema-names";

type SearchMatch = RequestResult<"search">["matches"][number];
type SearchMatchRule = NonNullable<RequestPayload<"search">["match"]>;
/** Every match rule `search` takes. */
export const searchMatchRules: readonly unknown[] = [
  "fuzzy",
  "contains",
  "qualified",
] satisfies SearchMatchRule[];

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

/**
 * What a query with a dot also finds before a table's name: its schema in lower case and a dot,
 * empty for a query without one and for a table without a schema to show.
 */
function schemaPrefixReader(document: Diagram, normalized: string): (table: Table) => string {
  const shownSchemas: ReadonlyMap<Id, string> = normalized.includes(".")
    ? shownSchemaNames(document)
    : new Map();
  return ({ schema_id: schemaId }) => {
    const schemaName = schemaId ? shownSchemas.get(schemaId) : undefined;
    return schemaName === undefined ? "" : `${schemaName.toLowerCase()}.`;
  };
}

/** The parts of a text before and after its first dot. */
function splitAtDot(text: string): [string, string] | undefined {
  const position = text.indexOf(".");
  return position < 0 ? undefined : [text.slice(0, position), text.slice(position + 1)];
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
  const enumNames = new Map(
    document.schema.enums.map((namedEnum) => [namedEnum.id, namedEnum.name] as const),
  );
  const schemaPrefix = schemaPrefixReader(document, normalized);
  if (matchRule === "qualified") {
    return qualifiedMatches(document, normalized, enumNames, schemaPrefix).slice(0, limit);
  }
  const isContainsOnly = matchRule === "contains";
  const nameScore = (text: string): number =>
    isContainsOnly && !text.includes(normalized) ? 0 : matchScore(normalized, text);
  const matches: SearchMatch[] = [];
  const add = (
    kind: "table" | "column",
    id: Id,
    tableId: Id,
    name: string,
    score: number,
    columnType?: string,
  ) => {
    if (score <= 0) {
      return;
    }
    const match: SearchMatch = {
      kind,
      id,
      table_id: tableId,
      name,
      score: Math.round(score * 1000) / 1000,
    };
    if (columnType !== undefined) {
      match.column_type = columnType;
    }
    matches.push(match);
  };
  for (const table of document.schema.tables) {
    const tableName = table.name.toLowerCase();
    const prefix = schemaPrefix(table);
    const qualifiedName = `${prefix}${tableName}`;
    // `core.users.em` is a column of `core.users`; `core.users` can be one of a table `core`.
    const inSchema = normalized.startsWith(prefix) ? normalized.slice(prefix.length) : "";
    const dottedParts = isContainsOnly
      ? undefined
      : (splitAtDot(inSchema) ?? splitAtDot(normalized));
    if (dottedParts) {
      const [tablePart, columnPart] = dottedParts;
      if (prefix !== "" && qualifiedName.includes(normalized)) {
        add("table", table.id, table.id, table.name, matchScore(normalized, qualifiedName));
      }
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
          columnTypeText(column.type, enumNames),
        );
      }
      continue;
    }
    add("table", table.id, table.id, table.name, nameScore(qualifiedName));
    for (const column of table.columns) {
      // A column ranks just below a table with the same score, so tables lead.
      add(
        "column",
        column.id,
        table.id,
        column.name,
        nameScore(column.name.toLowerCase()) * 0.98,
        columnTypeText(column.type, enumNames),
      );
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

/**
 * Tables whose name contains `normalized` and columns whose `table.column` contains it, in
 * diagram order: each table, then its columns (the command palette, NV-03).
 */
function qualifiedMatches(
  document: Diagram,
  normalized: string,
  enumNames: ReadonlyMap<Id, string>,
  schemaPrefix: (table: Table) => string,
): SearchMatch[] {
  const matches: SearchMatch[] = [];
  for (const table of document.schema.tables) {
    const tableName = `${schemaPrefix(table)}${table.name.toLowerCase()}`;
    if (tableName.includes(normalized)) {
      matches.push({ kind: "table", id: table.id, table_id: table.id, name: table.name, score: 1 });
    }
    for (const column of table.columns) {
      if (`${tableName}.${column.name.toLowerCase()}`.includes(normalized)) {
        matches.push({
          kind: "column",
          id: column.id,
          table_id: table.id,
          name: column.name,
          score: 1,
          column_type: columnTypeText(column.type, enumNames),
        });
      }
    }
  }
  return matches;
}
