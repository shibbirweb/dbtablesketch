<script lang="ts">
  // A column's attributes under its row in the Tables list (feature 13): its default value, auto
  // increment (an identity column on PostgreSQL) and, on MySQL for number types, unsigned. Each
  // change is one undo step. Opened from the column's ... menu (Attributes).
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import XIcon from "@lucide/svelte/icons/x";

  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { isNumberType } from "#lib/features/design-preview/preview-dialects.ts";
  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = { table: SampleTable; column: SampleColumn; onClose: () => void };

  let { table, column, onClose }: Props = $props();
  const diagram = usePreviewDiagram();
  const labels = messages.columnAttributes;
  const canBeUnsigned = $derived(diagram.dialect === "mysql" && isNumberType(column.type));

  const checkboxClass =
    "size-3.5 rounded border accent-(--blueprint) focus-visible:ring-3 focus-visible:ring-ring/40";
</script>

<div
  class="mt-1 mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-dashed bg-background/60 p-1.5 pl-2 text-[12px]"
  data-column-attributes={column.id}
  role="group"
  aria-label={labels.of(column.name)}
>
  <SlidersHorizontalIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
  <label class="flex min-w-36 flex-1 items-center gap-1.5">
    <span class="text-muted-foreground">{labels.defaultValue}</span>
    <input
      class="h-6 min-w-0 flex-1 rounded border bg-background px-1.5 font-mono text-[12px] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
      value={column.defaultValue ?? ""}
      placeholder={labels.noDefault}
      spellcheck="false"
      onchange={(event) =>
        diagram.setColumnAttributes(table.id, column.id, {
          defaultValue: event.currentTarget.value,
        })}
      onkeydown={(event) => {
        if (event.key === "Enter") {
          event.currentTarget.blur();
        }
      }}
    />
  </label>
  <label class="flex items-center gap-1.5">
    <input
      type="checkbox"
      class={checkboxClass}
      checked={Boolean(column.isAutoIncrement)}
      onchange={(event) =>
        diagram.setColumnAttributes(table.id, column.id, {
          isAutoIncrement: event.currentTarget.checked,
        })}
    />
    {diagram.dialect === "mysql" ? labels.autoIncrement : labels.identity}
  </label>
  {#if canBeUnsigned}
    <label class="flex items-center gap-1.5">
      <input
        type="checkbox"
        class={checkboxClass}
        checked={Boolean(column.isUnsigned)}
        onchange={(event) =>
          diagram.setColumnAttributes(table.id, column.id, {
            isUnsigned: event.currentTarget.checked,
          })}
      />
      {labels.unsigned}
    </label>
  {/if}
  <button
    type="button"
    class="ml-auto flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
    aria-label={labels.close}
    onclick={onClose}
  >
    <XIcon aria-hidden="true" class="size-3.5" />
  </button>
</div>
