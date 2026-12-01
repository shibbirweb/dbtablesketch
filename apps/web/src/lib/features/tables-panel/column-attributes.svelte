<script lang="ts">
  // A column's attributes panel under its row in the Tables list (CO-04.1): the default value
  // with the kind read from what is typed (CO-05), the comment (CO-12), and only the attributes
  // the type and dialect take, from the core's catalog: enum and set values (CO-09, CO-10),
  // auto increment (CO-06) and unsigned (CO-08). Text fields save when they are left or on
  // Enter; Escape puts the saved text back.
  import XIcon from "@lucide/svelte/icons/x";
  import type { Column, Table } from "@dbtablesketch/core-protocol";

  import { useColumnActions } from "#lib/commands/column-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useTypeCatalog } from "#lib/state/type-catalog.svelte.ts";

  import { catalogTypeOf, typeSupports, valuesText } from "./column-type-text.ts";
  import { defaultBadge, defaultText, inferDefault } from "./default-values.ts";

  type Props = {
    table: Table;
    column: Column;
    /** The field to focus when the panel opens. */
    focusField: "default" | "comment";
    onClose: () => void;
  };

  let { table, column, focusField, onClose }: Props = $props();

  const actions = useColumnActions();
  const catalog = useTypeCatalog();
  const text = messages.columnEditing;

  const family = $derived(catalogTypeOf(catalog.catalog, column.type)?.family);
  const takesValues = $derived(typeSupports(catalog.catalog, column.type, "values"));
  const takesAutoIncrement = $derived(typeSupports(catalog.catalog, column.type, "auto_increment"));
  const takesUnsigned = $derived(typeSupports(catalog.catalog, column.type, "unsigned"));
  const savedDefaultText = $derived(defaultText(column.default, family, catalog.catalog));
  let draftDefault = $state<string | null>(null);
  const shownDefault = $derived(draftDefault ?? savedDefaultText);
  const badge = $derived.by(() => {
    const value = inferDefault(shownDefault, family, catalog.catalog);
    return value ? text.defaultBadges[defaultBadge(value)] : null;
  });

  const panelId = $derived(`column-attributes-${column.id}`);

  function focusOnOpen(element: HTMLElement) {
    if (element.dataset.attributeField === focusField) {
      requestAnimationFrame(() => {
        element.focus();
        if (element instanceof HTMLInputElement) {
          element.select();
        }
      });
    }
  }

  /** Enter saves (by leaving the field), Escape puts the saved text back. */
  function handleTextKeys(event: KeyboardEvent, savedText: string) {
    const input = event.currentTarget as HTMLInputElement;
    if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      input.blur();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      input.value = savedText;
      draftDefault = null;
      input.blur();
    }
  }

  const fieldClass =
    "h-7 min-w-0 flex-1 rounded-md border bg-background px-2 font-mono text-[12px] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60";
  const labelClass = "w-24 shrink-0 text-[11.5px] text-muted-foreground";
</script>

<div
  id={panelId}
  role="group"
  aria-label={text.attributesOf(column.name)}
  class="mt-1 mb-2 ml-4 space-y-1.5 rounded-md border bg-card p-2 shadow-sm"
  data-column-attributes={column.id}
>
  <div class="flex items-center justify-between">
    <p class="font-mono text-[10.5px] tracking-wide text-muted-foreground uppercase">
      {text.attributes}
    </p>
    <button
      type="button"
      class="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      aria-label={text.closeAttributes}
      onclick={onClose}
    >
      <XIcon aria-hidden="true" class="size-3.5" />
    </button>
  </div>

  <label class="flex items-center gap-2">
    <span class={labelClass}>{text.defaultValue}</span>
    <input
      {@attach focusOnOpen}
      data-attribute-field="default"
      class={fieldClass}
      value={savedDefaultText}
      spellcheck="false"
      autocomplete="off"
      title={text.defaultValueHint}
      disabled={!actions.isEditable}
      oninput={(event) => (draftDefault = event.currentTarget.value)}
      onkeydown={(event) => handleTextKeys(event, savedDefaultText)}
      onchange={async (event) => {
        await actions.setDefault(table, column, event.currentTarget.value);
        draftDefault = null;
      }}
      onblur={() => (draftDefault = null)}
    />
    {#if badge}
      <span
        class="shrink-0 rounded border border-blueprint/40 bg-blueprint-soft px-1.5 py-px font-mono text-[10.5px] text-blueprint"
        data-testid="default-badge"
      >
        {badge}
      </span>
    {/if}
  </label>

  {#if takesValues}
    <label class="flex items-center gap-2">
      <span class={labelClass}>{text.values}</span>
      <input
        class={fieldClass}
        value={valuesText(column.type)}
        placeholder={text.valuesHint}
        spellcheck="false"
        autocomplete="off"
        disabled={!actions.isEditable}
        onkeydown={(event) => handleTextKeys(event, valuesText(column.type))}
        onchange={(event) => void actions.setValues(table, column, event.currentTarget.value)}
      />
    </label>
  {/if}

  {#if takesAutoIncrement || takesUnsigned}
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 pl-26">
      {#if takesAutoIncrement}
        <label class="flex items-center gap-1.5 text-[12px]">
          <input
            type="checkbox"
            class="size-3.5 accent-(--blueprint)"
            checked={column.auto_increment}
            disabled={!actions.isEditable}
            onchange={(event) =>
              void actions.setAutoIncrement(table, column, event.currentTarget.checked)}
          />
          {text.autoIncrement}
        </label>
      {/if}
      {#if takesUnsigned}
        <label class="flex items-center gap-1.5 text-[12px]">
          <input
            type="checkbox"
            class="size-3.5 accent-(--blueprint)"
            checked={column.unsigned}
            disabled={!actions.isEditable}
            onchange={(event) =>
              void actions.setUnsigned(table, column, event.currentTarget.checked)}
          />
          {text.unsigned}
        </label>
      {/if}
    </div>
  {/if}

  <label class="flex items-center gap-2">
    <span class={labelClass}>{text.comment}</span>
    <input
      {@attach focusOnOpen}
      data-attribute-field="comment"
      data-column-comment={column.id}
      class="{fieldClass} font-sans"
      value={column.comment}
      placeholder={messages.addCommentPlaceholder}
      title={messages.commentHint}
      disabled={!actions.isEditable}
      onkeydown={(event) => handleTextKeys(event, column.comment)}
      onchange={(event) => void actions.setComment(table, column, event.currentTarget.value)}
    />
  </label>
</div>
