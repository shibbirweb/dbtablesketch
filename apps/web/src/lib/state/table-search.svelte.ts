// The Tables list search (NV-07), shared by the list, which shows only the matching tables, and
// the canvas, which dims the tables that do not match and highlights the matching columns
// (NV-07.2), as the design preview does. The matches come from the core's `search` over table
// and column names, a short moment after the last key, so the list and the canvas agree. As in
// the preview, a name matches when it holds the typed text, ignoring case (the editor asks the
// core for `contains` matches, not fuzzy ones).
import type { Id, RequestResult } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

const contextKey = Symbol("table-search");

type SearchMatch = RequestResult<"search">["matches"][number];

/** How long typing pauses before the core searches, in milliseconds. */
const searchDelay = 120;
/** The most matches one search returns. */
const searchLimit = 5000;

export class TableSearch {
  /** The text in the Tables list search field. */
  text = $state("");
  /** Table ids matching the search (by name or a column); null: no search, or not answered. */
  matchingTableIds = $state.raw<ReadonlySet<Id> | null>(null);
  /** Columns whose name matches the search, highlighted on the canvas. */
  matchingColumnIds = $state.raw<ReadonlySet<Id>>(new Set());
  readonly isSearching = $derived(this.text.trim() !== "");

  readonly #search: (query: string, limit: number) => Promise<SearchMatch[]>;
  #searchTimer: ReturnType<typeof setTimeout> | null = null;
  #searchSequence = 0;

  constructor(search: (query: string, limit: number) => Promise<SearchMatch[]>) {
    this.#search = search;
  }

  /**
   * Searches again for the current text, a moment later; the editor calls it when the text or
   * the diagram changes (a rename can change the matches).
   */
  refresh(): void {
    const query = this.text.trim();
    this.#stopTimer();
    const sequence = ++this.#searchSequence;
    if (query === "") {
      this.matchingTableIds = null;
      this.matchingColumnIds = new Set();
      return;
    }
    this.#searchTimer = setTimeout(async () => {
      const matches = await this.#search(query, searchLimit).catch(() => []);
      if (sequence === this.#searchSequence) {
        this.matchingTableIds = new Set(matches.map((match) => match.table_id));
        this.matchingColumnIds = new Set(
          matches.filter((match) => match.kind === "column").map((match) => match.id),
        );
      }
    }, searchDelay);
  }

  stop(): void {
    this.#stopTimer();
    this.#searchSequence += 1;
  }

  #stopTimer(): void {
    if (this.#searchTimer) {
      clearTimeout(this.#searchTimer);
      this.#searchTimer = null;
    }
  }
}

export function provideTableSearch(tableSearch: TableSearch): TableSearch {
  return setContext(contextKey, tableSearch);
}

export function useTableSearch(): TableSearch {
  return getContext<TableSearch>(contextKey);
}
