<script lang="ts">
  // The column type picker (CO-03): a combobox over the diagram dialect's types from the core's
  // catalog. Focus opens the list, grouped (numbers, text, date and time, other, and on
  // PostgreSQL the diagram's named enums, CO-09.5) with a short description per type; typing filters it, aliases included (`int8` finds `bigint`). Up and
  // Down move, Enter picks and moves on, Escape closes, Tab keeps the text. Picking fills in
  // default params (`varchar(255)`) unless some were typed; an unknown name is kept as a custom
  // type, which the core flags in Issues (CO-03.3), except on SQLite, which takes any (DB-10.3).
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import { tick } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useTypeCatalog } from "#lib/state/type-catalog.svelte.ts";

  import {
    defaultParamText,
    matchingTypes,
    typeGroupOf,
    typeGroups,
    typeTextForPick,
    type NamedEnumChoice,
    type TypeMatch,
  } from "./column-type-text.ts";

  type Props = {
    value: string;
    columnId: string;
    ariaLabel: string;
    /** The dialect's name for the "no type matches" note. */
    dialectName: string;
    /** Another note for a name the list does not have, from the text typed (SQLite, DB-10.3). */
    unlistedTypeNote?: ((typeText: string) => string) | undefined;
    /** The field's tooltip, if it has one (SQLite's affinity, DB-10.3). */
    tooltip?: string | undefined;
    /** The diagram's named enums, listed in the Enums group (PostgreSQL, CO-09.5). */
    namedEnums?: NamedEnumChoice[];
    isDisabled: boolean;
    onCommit: (typeText: string) => void;
    /** Enter was pressed (after any pick); Ctrl/Cmd+Enter reports `withModifier`. */
    onEnter: (withModifier: boolean) => void;
    onFocus: () => void;
  };

  let {
    value,
    columnId,
    ariaLabel,
    dialectName,
    unlistedTypeNote,
    tooltip,
    namedEnums = [],
    isDisabled,
    onCommit,
    onEnter,
    onFocus,
  }: Props = $props();

  const catalog = useTypeCatalog();

  let field = $state<HTMLInputElement | null>(null);
  let draftText = $state("");
  let isOpen = $state(false);
  /** Typing narrows the list; just focusing shows every type. */
  let hasTyped = $state(false);
  let activeIndex = $state(-1);
  let listPosition = $state({ left: 0, top: 0, width: 280, opensUpward: false });

  const listId = $derived(`column-types-${columnId}`);
  const listHeight = 288;

  $effect(() => {
    if (!isOpen) {
      draftText = value;
    }
  });

  type ListEntry =
    { kind: "heading"; label: string } | ({ kind: "option"; index: number } & TypeMatch);

  const options = $derived(matchingTypes(catalog.catalog, hasTyped ? draftText : "", namedEnums));
  const entries = $derived.by((): ListEntry[] => {
    if (hasTyped && draftText.trim() !== "") {
      return options.map((option, index) => ({ kind: "option" as const, ...option, index }));
    }
    let index = 0;
    return typeGroups.flatMap((group) => {
      const groupOptions = options.filter((option) => typeGroupOf(option) === group);
      if (groupOptions.length === 0) {
        return [];
      }
      return [
        {
          kind: "heading" as const,
          label: group === "enums" ? messages.enumTypeGroup : messages.columnTypeGroups[group],
        },
        ...groupOptions.map((option) => ({ kind: "option" as const, ...option, index: index++ })),
      ];
    });
  });
  /** The options in list order, for the arrow keys. */
  const orderedOptions = $derived(
    entries.flatMap((entry) => (entry.kind === "option" ? [entry] : [])),
  );

  function placeList() {
    if (!field) {
      return;
    }
    const rect = field.getBoundingClientRect();
    const roomBelow = window.innerHeight - rect.bottom;
    const opensUpward = roomBelow < listHeight + 16 && rect.top > roomBelow;
    listPosition = {
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 296)),
      top: opensUpward ? rect.top - 4 : rect.bottom + 4,
      width: Math.max(rect.width, 280),
      opensUpward,
    };
  }

  function open() {
    placeList();
    isOpen = true;
    const typed = draftText.trim().toLowerCase();
    activeIndex = orderedOptions.findIndex(
      (option) => typeTextForPick(option.catalogType, draftText) === typed,
    );
  }

  function close() {
    isOpen = false;
    hasTyped = false;
    activeIndex = -1;
  }

  function commit(typeText: string) {
    draftText = typeText;
    if (typeText.trim() !== "" && typeText.trim() !== value) {
      onCommit(typeText.trim());
    }
  }

  function pick(option: TypeMatch) {
    commit(typeTextForPick(option.catalogType, hasTyped ? draftText : ""));
    close();
  }

  async function scrollActiveIntoView() {
    await tick();
    document
      .getElementById(`${listId}-option-${activeIndex}`)
      ?.scrollIntoView({ block: "nearest" });
  }

  function handleKeyDown(event: KeyboardEvent) {
    // Alt with an arrow key moves the column (CO-13.2), so the row handles it.
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !event.altKey) {
      event.preventDefault();
      if (!isOpen) {
        open();
        return;
      }
      const step = event.key === "ArrowDown" ? 1 : -1;
      const count = orderedOptions.length;
      activeIndex = count === 0 ? -1 : (activeIndex + step + count) % count;
      void scrollActiveIntoView();
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      const activeOption = isOpen ? orderedOptions[activeIndex] : undefined;
      if (activeOption) {
        pick(activeOption);
      } else {
        commit(draftText);
        close();
      }
      onEnter(event.metaKey || event.ctrlKey);
      return;
    }
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      draftText = value;
      close();
    }
  }

  // The list is placed on the page, so it closes when the panel scrolls under it.
  $effect(() => {
    if (!isOpen) {
      return;
    }
    const closeOnScroll = (event: Event) => {
      const scrolled = event.target;
      const movesTheField =
        scrolled === document ||
        (scrolled instanceof Node &&
          field !== null &&
          scrolled !== field &&
          scrolled.contains(field));
      if (movesTheField) {
        commit(draftText);
        close();
      }
    };
    window.addEventListener("scroll", closeOnScroll, true);
    window.addEventListener("resize", closeOnScroll);
    return () => {
      window.removeEventListener("scroll", closeOnScroll, true);
      window.removeEventListener("resize", closeOnScroll);
    };
  });
</script>

<div class="relative min-w-0 flex-[9]">
  <input
    bind:this={field}
    bind:value={draftText}
    data-column-type={columnId}
    role="combobox"
    aria-label={ariaLabel}
    title={tooltip}
    aria-autocomplete="list"
    aria-expanded={isOpen}
    aria-controls={listId}
    aria-activedescendant={isOpen && activeIndex >= 0
      ? `${listId}-option-${activeIndex}`
      : undefined}
    spellcheck="false"
    autocomplete="off"
    disabled={isDisabled}
    class="h-8 w-full min-w-0 rounded-md border bg-background pr-6 pl-2 font-mono text-[12.5px] text-muted-foreground focus-visible:border-ring focus-visible:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60"
    onfocus={() => {
      onFocus();
      open();
    }}
    oninput={() => {
      hasTyped = true;
      activeIndex = orderedOptions.length > 0 ? 0 : -1;
      if (!isOpen) {
        open();
      }
    }}
    onblur={() => {
      commit(draftText);
      close();
    }}
    onkeydown={handleKeyDown}
  />
  <button
    type="button"
    tabindex="-1"
    aria-hidden="true"
    disabled={isDisabled}
    class="absolute top-1/2 right-1 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
    onpointerdown={(event) => {
      event.preventDefault();
      if (isOpen) {
        close();
      } else {
        field?.focus();
      }
    }}
  >
    <ChevronDownIcon class="size-3.5" />
  </button>
</div>

{#if isOpen}
  <div
    id={listId}
    role="listbox"
    aria-label={messages.columnTypes}
    class="fixed z-50 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
    style="left: {listPosition.left}px; top: {listPosition.top}px; width: {listPosition.width}px; max-height: {listHeight}px; {listPosition.opensUpward
      ? 'transform: translateY(-100%);'
      : ''}"
  >
    {#if orderedOptions.length === 0}
      <p class="px-2 py-2 text-xs text-muted-foreground">
        {unlistedTypeNote?.(draftText.trim()) ??
          messages.columnEditing.customType(draftText.trim(), dialectName)}
      </p>
    {/if}
    {#each entries as entry, entryIndex (entry.kind === "heading" ? `heading-${entryIndex}` : `${entry.isNamedEnum ? "enum:" : ""}${entry.catalogType.name}`)}
      {#if entry.kind === "heading"}
        <p
          role="presentation"
          class="px-2 pt-2 pb-1 font-mono text-[10.5px] tracking-wide text-muted-foreground uppercase"
        >
          {entry.label}
        </p>
      {:else}
        <!-- Options are picked by pointer here and by the keyboard from the field. -->
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          id="{listId}-option-{entry.index}"
          role="option"
          aria-selected={entry.index === activeIndex}
          tabindex="-1"
          class="flex cursor-pointer items-baseline gap-2 rounded-md px-2 py-1 aria-selected:bg-blueprint-soft"
          onpointerdown={(event) => event.preventDefault()}
          onpointermove={() => (activeIndex = entry.index)}
          onclick={() => pick(entry)}
        >
          <span class="font-mono text-[12.5px] font-medium text-foreground">
            {entry.catalogType.name}<span class="text-muted-foreground"
              >{defaultParamText(entry.catalogType)}</span
            >
          </span>
          {#if entry.matchedAlias}
            <span class="font-mono text-[11px] text-blueprint">{entry.matchedAlias}</span>
          {/if}
          <span class="ml-auto truncate text-[11.5px] text-muted-foreground">
            {entry.catalogType.description}
          </span>
        </div>
      {/if}
    {/each}
  </div>
{/if}
