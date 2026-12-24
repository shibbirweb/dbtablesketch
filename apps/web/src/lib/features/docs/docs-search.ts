// The docs' own search (DC-03): plain text over the names of the description on the page, so it needs
// no core. The names are put in order once; an answer is then one pass over them, already sorted.
import {
  shownDocsName,
  type DocsColumn,
  type DocsDescription,
  type DocsTable,
} from "./docs-description.ts";

export type DocsFoundColumn = { table: DocsTable; column: DocsColumn };

/** What was found of one kind: how many in all, and the first of them. */
export type DocsFound<Found> = { count: number; first: readonly Found[] };

export type DocsSearchAnswer = {
  tables: DocsFound<DocsTable>;
  columns: DocsFound<DocsFoundColumn>;
};

/** Finds the tables and columns of a text. */
export type DocsSearch = (text: string) => DocsSearchAnswer;

/** The most tables, and the most columns, an answer lists. */
export const listedMatches = 50;

type SearchedName<Found> = {
  found: Found;
  /** In lower case, as `qualifiedName` is. */
  name: string;
  /** The name with what it is in: `core.users`, `core.users.email`. */
  qualifiedName: string;
};

/** Sorted by name; those of one name keep their order. */
function sortByName<Found>(names: readonly SearchedName<Found>[]): SearchedName<Found>[] {
  // Many columns share a name (`id`, `created_at`), so far fewer names than columns are compared.
  const namesByText = new Map<string, SearchedName<Found>[]>();
  for (const searchedName of names) {
    const sameNames = namesByText.get(searchedName.name);
    if (sameNames === undefined) {
      namesByText.set(searchedName.name, [searchedName]);
    } else {
      sameNames.push(searchedName);
    }
  }
  const { compare } = new Intl.Collator("en");
  return [...namesByText.keys()].toSorted(compare).flatMap((text) => namesByText.get(text)!);
}

/** Exact names first, then those that start with the text, then the rest, each by name (DC-03.2). */
function findNames<Found>(names: readonly SearchedName<Found>[], text: string): DocsFound<Found> {
  const exact: Found[] = [];
  const starting: Found[] = [];
  const holding: Found[] = [];
  // A name with a dot in it is looked for with its table and schema, as in the Tables list.
  const isQualified = text.includes(".");
  for (const { found, name, qualifiedName } of names) {
    if (name === text || (isQualified && qualifiedName === text)) {
      exact.push(found);
    } else if (name.startsWith(text) || (isQualified && qualifiedName.startsWith(text))) {
      starting.push(found);
    } else if (name.includes(text) || (isQualified && qualifiedName.includes(text))) {
      holding.push(found);
    }
  }
  return {
    count: exact.length + starting.length + holding.length,
    first: [
      ...exact.slice(0, listedMatches),
      ...starting.slice(0, listedMatches),
      ...holding.slice(0, listedMatches),
    ].slice(0, listedMatches),
  };
}

/** Makes the search of a diagram's docs. */
export function createDocsSearch({ tables }: DocsDescription): DocsSearch {
  const tableNames: SearchedName<DocsTable>[] = [];
  const columnNames: SearchedName<DocsFoundColumn>[] = [];
  for (const table of tables) {
    const qualifiedTableName = shownDocsName(table).toLowerCase();
    tableNames.push({
      found: table,
      name: table.name.toLowerCase(),
      qualifiedName: qualifiedTableName,
    });
    for (const column of table.columns) {
      const name = column.name.toLowerCase();
      columnNames.push({
        found: { table, column },
        name,
        qualifiedName: `${qualifiedTableName}.${name}`,
      });
    }
  }
  const sortedTableNames = sortByName(tableNames);
  const sortedColumnNames = sortByName(columnNames);

  return (text) => {
    const searchedText = text.trim().toLowerCase();
    if (searchedText === "") {
      return { tables: { count: 0, first: [] }, columns: { count: 0, first: [] } };
    }
    return {
      tables: findNames(sortedTableNames, searchedText),
      columns: findNames(sortedColumnNames, searchedText),
    };
  };
}
