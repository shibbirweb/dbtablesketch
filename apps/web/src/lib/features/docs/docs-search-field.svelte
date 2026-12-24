<script lang="ts">
  // The docs' search as one field with its results under it (DC-03.1), in the dialog Ctrl/Cmd+K opens
  // and on the page of a table that is not there (DC-02.5). Up and Down move, Enter opens.
  import type { Attachment } from "svelte/attachments";

  import { docsMessages } from "#lib/i18n/docs-messages.ts";

  import { docsColumnAddress, docsTableAddress } from "./docs-addresses.ts";
  import { shownDocsName, type DocsDescription } from "./docs-description.ts";
  import { createDocsSearch } from "./docs-search.ts";

  type Props = {
    description: DocsDescription;
    docsAddress: string;
    /** The id of a text that says why the search is here. */
    describedBy?: string;
    /** Opens the address of a table or a column, resolved. */
    onOpen: (address: string) => void;
  };

  let { description, docsAddress, describedBy, onOpen }: Props = $props();

  const fieldId = $props.id();
  const labels = docsMessages.search;

  type SearchResult = { id: string; address: string; name: string; tableName: string | null };

  let searchText = $state("");
  const search = $derived(createDocsSearch(description));
  const answer = $derived(search(searchText));
  const groups = $derived(
    [
      {
        id: `${fieldId}-tables`,
        label: docsMessages.tables,
        count: answer.tables.count,
        firstPosition: 0,
        results: answer.tables.first.map((table): SearchResult => ({
          id: table.id,
          address: docsTableAddress(docsAddress, table),
          name: shownDocsName(table),
          tableName: null,
        })),
      },
      {
        id: `${fieldId}-columns`,
        label: docsMessages.columns,
        count: answer.columns.count,
        firstPosition: answer.tables.first.length,
        results: answer.columns.first.map(({ table, column }): SearchResult => ({
          id: column.id,
          address: docsColumnAddress(docsAddress, table, column.name),
          name: column.name,
          tableName: shownDocsName(table),
        })),
      },
    ].filter(({ results }) => results.length > 0),
  );
  const results = $derived(groups.flatMap((group) => group.results));
  /** Back at the first result with every new text. */
  let activePosition = $derived.by(() => {
    void searchText;
    return 0;
  });
  const status = $derived.by(() => {
    if (searchText.trim() === "") {
      return labels.hint;
    }
    return results.length === 0
      ? labels.nothing
      : labels.found(answer.tables.count, answer.columns.count);
  });

  const optionId = (position: number) => `${fieldId}-result-${position}`;

  function moveTo(position: number) {
    activePosition = Math.max(0, Math.min(results.length - 1, position));
    document.getElementById(optionId(activePosition))?.scrollIntoView({ block: "nearest" });
  }

  function handleKeyDown(event: KeyboardEvent) {
    // Enter that ends a composed character is not for the results.
    if (event.isComposing) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveTo(activePosition + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const result = results[activePosition];
      if (result !== undefined) {
        onOpen(result.address);
      }
    }
  }

  const focusAtOnce: Attachment<HTMLInputElement> = (field) => {
    field.focus({ preventScroll: true });
  };
</script>

<div data-docs-search>
  <input
    {@attach focusAtOnce}
    bind:value={searchText}
    type="text"
    role="combobox"
    autocomplete="off"
    autocapitalize="off"
    spellcheck="false"
    aria-autocomplete="list"
    aria-expanded={results.length > 0}
    aria-controls={results.length > 0 ? `${fieldId}-results` : undefined}
    aria-activedescendant={results.length > 0 ? optionId(activePosition) : undefined}
    aria-label={labels.field}
    aria-describedby={describedBy}
    placeholder={labels.placeholder}
    class="h-12 w-full rounded-t-[inherit] border-b bg-transparent px-4 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset sm:text-sm"
    onkeydown={handleKeyDown}
  />
  {#if results.length > 0}
    <div
      id="{fieldId}-results"
      role="listbox"
      aria-label={labels.results}
      class="max-h-80 overflow-y-auto overscroll-contain p-1.5"
    >
      {#each groups as group (group.id)}
        <div role="group" aria-labelledby={group.id}>
          <div
            id={group.id}
            role="presentation"
            class="flex justify-between px-2 pt-2 pb-1 text-xs font-semibold text-muted-foreground"
          >
            {group.label}
            {#if group.count > group.results.length}
              <span class="font-normal">{labels.firstOf(group.results.length, group.count)}</span>
            {/if}
          </div>
          {#each group.results as result, positionInGroup (result.id)}
            {@const position = group.firstPosition + positionInGroup}
            <!-- The field handles the keyboard (combobox); the results take the pointer. -->
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
            <div
              id={optionId(position)}
              role="option"
              aria-selected={position === activePosition}
              class="flex cursor-pointer items-baseline gap-3 rounded-md px-2 py-1.5 font-mono text-sm aria-selected:bg-accent"
              onpointermove={() => (activePosition = position)}
              onclick={() => onOpen(result.address)}
            >
              <span class="min-w-0 flex-1 truncate">{result.name}</span>
              {#if result.tableName !== null}
                <span class="max-w-1/2 shrink-0 truncate text-xs text-muted-foreground"
                  >{result.tableName}</span
                >
              {/if}
            </div>
          {/each}
        </div>
      {/each}
    </div>
  {/if}
  <p role="status" class="border-t px-4 py-2 text-xs text-muted-foreground">
    {status}
  </p>
</div>
