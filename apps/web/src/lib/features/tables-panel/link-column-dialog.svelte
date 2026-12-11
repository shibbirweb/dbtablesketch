<script lang="ts">
  // A column's Link to (11-ui-architecture.md, Interaction rules): the keyboard way to draw a
  // relationship (RL-01). It searches the diagram's columns with the core's `search`; picking one
  // links the two columns by the drawing rule (a primary key on either end is the referenced
  // side, otherwise this column holds the foreign key), as one undo step. Arrow keys move through
  // the matches and Enter picks one.
  import type { Column, Id, Table } from "@dbtablesketch/core-protocol";

  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { useRelationshipActions } from "#lib/commands/relationship-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useCoreSession } from "#lib/state/core-session.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";

  type Props = { table: Table; column: Column; onClose: () => void };

  let { table, column, onClose }: Props = $props();

  const actions = useRelationshipActions();
  const session = useCoreSession();
  const index = useDiagramIndex();
  const labels = messages.relationshipEditing;

  type Match = { tableId: Id; columnId: Id; label: string };

  let query = $state("");
  let matches = $state.raw<Match[]>([]);
  let activePosition = $state(0);
  const activeMatch = $derived(matches[activePosition]);
  let searchGeneration = 0;

  async function search(text: string) {
    const generation = ++searchGeneration;
    if (text.trim() === "") {
      matches = [];
      return;
    }
    const found = await session.search(text.trim(), 40).catch(() => []);
    if (generation !== searchGeneration) {
      return;
    }
    matches = found
      .filter((match) => match.kind === "column" && match.id !== column.id)
      .slice(0, 12)
      .map((match) => ({
        tableId: match.table_id,
        columnId: match.id,
        label: `${index.get(match.table_id)?.name ?? ""}.${match.name}`,
      }));
    activePosition = 0;
  }

  async function pick(match: Match) {
    const detail = await session.objectDetail(match.tableId).catch(() => null);
    const target =
      detail?.kind === "table"
        ? detail.table.columns.find((candidate) => candidate.id === match.columnId)
        : undefined;
    if (!target) {
      return;
    }
    onClose();
    await actions.link(
      {
        tableId: table.id,
        columnId: column.id,
        isPrimaryKey: column.primary_key,
        isNullable: column.nullable,
      },
      {
        tableId: match.tableId,
        columnId: match.columnId,
        isPrimaryKey: target.primary_key,
        isNullable: target.nullable,
      },
      { source: `${table.name}.${column.name}`, target: match.label },
      false,
    );
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      activePosition = Math.max(0, Math.min(matches.length - 1, activePosition + step));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const match = matches[activePosition];
      if (match) {
        void pick(match);
      }
    }
  }
</script>

<Dialog.Root
  open={true}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      onClose();
    }
  }}
>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{labels.linkDialogTitle(`${table.name}.${column.name}`)}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.linkDialogDescription}
      </Dialog.Description>
    </Dialog.Header>
    <label class="grid gap-1.5">
      <span class="text-sm font-medium">{labels.linkSearchLabel}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input
        type="text"
        role="combobox"
        aria-expanded={matches.length > 0}
        aria-controls="link-column-matches"
        aria-activedescendant={activeMatch ? `link-match-${activeMatch.columnId}` : undefined}
        autofocus
        autocomplete="off"
        spellcheck="false"
        placeholder={labels.linkSearchPlaceholder}
        class="h-9 w-full rounded-md border bg-background px-3 font-mono text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        value={query}
        oninput={(event) => {
          query = event.currentTarget.value;
          void search(query);
        }}
        onkeydown={handleKeyDown}
      />
    </label>
    {#if matches.length > 0}
      <ul
        id="link-column-matches"
        role="listbox"
        aria-label={labels.linkSearchLabel}
        class="max-h-64 overflow-auto"
      >
        {#each matches as match, position (match.columnId)}
          <li
            id="link-match-{match.columnId}"
            role="option"
            aria-selected={position === activePosition}
            class="cursor-pointer rounded-md px-2 py-1.5 font-mono text-sm aria-selected:bg-accent"
            onpointerenter={() => (activePosition = position)}
            onclick={() => void pick(match)}
            onkeydown={handleKeyDown}
          >
            {match.label}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="px-2 py-1.5 text-sm text-muted-foreground">
        {query.trim() === "" ? labels.linkSearchHint : labels.noLinkMatches}
      </p>
    {/if}
  </Dialog.Content>
</Dialog.Root>
