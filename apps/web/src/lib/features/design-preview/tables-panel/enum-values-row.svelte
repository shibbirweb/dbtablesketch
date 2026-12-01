<script lang="ts">
  // An enum column's values, under its row in the Tables list (feature 4). Values are chips:
  // Enter or a comma adds what was typed, x removes a value, Backspace in the empty field removes
  // the last one, and a chip moves by dragging or Alt+Left/Right. On MySQL the values belong to
  // the column (`enum` or `set`); on PostgreSQL they belong to the named enum type the column
  // uses, whose name is edited here too and whose values every column using it shares. Each
  // change is one undo step.
  import ListIcon from "@lucide/svelte/icons/list";
  import XIcon from "@lucide/svelte/icons/x";
  import { tick } from "svelte";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import {
    PreviewDiagram,
    usePreviewDiagram,
  } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = { table: SampleTable; column: SampleColumn };

  let { table, column }: Props = $props();
  const diagram = usePreviewDiagram();

  const namedEnum = $derived(diagram.enumOf(column));
  const values = $derived(diagram.enumValuesOf(column) ?? []);
  const sharedColumnCount = $derived(
    namedEnum
      ? diagram.tables.flatMap((candidate) =>
          candidate.columns.filter((candidateColumn) => candidateColumn.enumId === namedEnum.id),
        ).length
      : 1,
  );

  let valueField = $state<HTMLInputElement | null>(null);
  let chipList = $state<HTMLUListElement | null>(null);
  /** While a chip is dragged: its index and the index it would drop at. */
  let chipDrag = $state<{ fromIndex: number; toIndex: number } | null>(null);

  function saveValues(nextValues: string[]) {
    if (namedEnum) {
      diagram.setEnumValues(namedEnum.id, nextValues);
    } else if (PreviewDiagram.isEnumColumn(column)) {
      diagram.setColumnEnumValues(table.id, column.id, nextValues);
    }
  }

  /** Adds the typed values (a comma separates several); a value already there is skipped. */
  function addTypedValues(text: string) {
    const typedValues = text
      .split(",")
      .map((value) => value.trim())
      .filter((value) => value !== "");
    const repeated = typedValues.find((value) => values.includes(value));
    if (repeated) {
      toast(messages.enumValueRepeated(repeated));
    }
    const newValues = typedValues.filter((value) => !values.includes(value));
    if (newValues.length > 0) {
      saveValues([...values, ...newValues]);
    }
  }

  function moveValue(fromIndex: number, toIndex: number) {
    const value = values[fromIndex];
    if (value === undefined || toIndex < 0 || toIndex >= values.length || toIndex === fromIndex) {
      return;
    }
    const reordered = values.filter((_value, index) => index !== fromIndex);
    reordered.splice(toIndex, 0, value);
    saveValues(reordered);
  }

  async function moveValueWithKeyboard(event: KeyboardEvent, index: number) {
    if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const toIndex = index + (event.key === "ArrowLeft" ? -1 : 1);
    moveValue(index, toIndex);
    await tick();
    chipList?.querySelector<HTMLElement>(`[data-enum-chip="${toIndex}"]`)?.focus();
  }

  function startChipDrag(event: PointerEvent, index: number) {
    if (event.button !== 0) {
      return;
    }
    const chip = event.currentTarget as HTMLElement;
    chip.setPointerCapture(event.pointerId);
    chipDrag = { fromIndex: index, toIndex: index };
  }

  /** The chip under the pointer is where the dragged one lands. */
  function moveChipDrag(event: PointerEvent) {
    if (!chipDrag || !chipList) {
      return;
    }
    const chips = [...chipList.querySelectorAll<HTMLElement>("[data-enum-chip]")];
    const target = chips.findIndex((chip) => {
      const bounds = chip.getBoundingClientRect();
      return (
        event.clientX >= bounds.left &&
        event.clientX <= bounds.right &&
        event.clientY >= bounds.top - 3 &&
        event.clientY <= bounds.bottom + 3
      );
    });
    if (target >= 0) {
      chipDrag = { ...chipDrag, toIndex: target };
    }
  }

  function finishChipDrag(shouldDrop: boolean) {
    const drag = chipDrag;
    chipDrag = null;
    if (shouldDrop && drag) {
      moveValue(drag.fromIndex, drag.toIndex);
    }
  }
</script>

<div
  class="mt-1 mb-1.5 flex flex-col gap-1.5 rounded-md border border-dashed bg-background/60 p-1.5 pl-2"
  data-enum-values={column.id}
>
  {#if namedEnum}
    <label class="flex items-center gap-1.5">
      <span class="text-[11px] font-medium text-muted-foreground">{messages.enumTypeName}</span>
      <input
        class="h-6 min-w-0 flex-1 rounded border bg-background px-1.5 font-mono text-[12px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
        value={namedEnum.name}
        spellcheck="false"
        aria-label={messages.enumTypeNameOf(column.name)}
        onchange={(event) => {
          const field = event.currentTarget;
          if (!diagram.renameEnum(namedEnum.id, field.value)) {
            toast(messages.enumNameTaken(field.value.trim()));
          }
          field.value = namedEnum.name;
        }}
      />
      {#if sharedColumnCount > 1}
        <span class="text-[11px] whitespace-nowrap text-muted-foreground">
          {messages.enumSharedBy(sharedColumnCount)}
        </span>
      {/if}
    </label>
  {/if}
  <div class="flex items-start gap-1.5">
    <ListIcon aria-hidden="true" class="mt-1 size-3.5 shrink-0 text-muted-foreground" />
    <ul
      bind:this={chipList}
      class="flex min-w-0 flex-1 flex-wrap items-center gap-1"
      aria-label={messages.enumValuesOf(column.name)}
    >
      {#each values as value, index (value)}
        <li
          class="flex items-center rounded border bg-card font-mono text-[11.5px] {chipDrag?.toIndex ===
            index && chipDrag.fromIndex !== index
            ? 'ring-2 ring-blueprint'
            : ''} {chipDrag?.fromIndex === index ? 'opacity-50' : ''}"
        >
          <button
            type="button"
            data-enum-chip={index}
            class="cursor-grab touch-none rounded-l px-1.5 py-0.5 focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none active:cursor-grabbing"
            title={messages.enumValueHint}
            aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
            onpointerdown={(event) => startChipDrag(event, index)}
            onpointermove={moveChipDrag}
            onpointerup={() => finishChipDrag(true)}
            onpointercancel={() => finishChipDrag(false)}
            onkeydown={(event) => void moveValueWithKeyboard(event, index)}
          >
            {value}
          </button>
          <button
            type="button"
            class="flex size-5 items-center justify-center rounded-r text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            aria-label={messages.removeEnumValue(value)}
            onclick={() => saveValues(values.filter((candidate) => candidate !== value))}
          >
            <XIcon aria-hidden="true" class="size-3" />
          </button>
        </li>
      {/each}
      <li class="min-w-24 flex-1">
        <input
          bind:this={valueField}
          data-enum-value-input={column.id}
          class="h-6 w-full rounded border border-transparent bg-transparent px-1 font-mono text-[12px] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none"
          placeholder={messages.enumValuePlaceholder}
          spellcheck="false"
          autocomplete="off"
          aria-label={messages.addEnumValueTo(column.name)}
          onkeydown={(event) => {
            const field = event.currentTarget;
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              event.stopPropagation();
              addTypedValues(field.value);
              field.value = "";
            } else if (event.key === "Backspace" && field.value === "" && values.length > 0) {
              event.preventDefault();
              saveValues(values.slice(0, -1));
            } else if (event.key === "Escape") {
              // Clears the field only; the table stays open in the list.
              event.stopPropagation();
              field.value = "";
              field.blur();
            }
          }}
          onpaste={(event) => {
            const pasted = event.clipboardData?.getData("text") ?? "";
            if (pasted.includes(",")) {
              event.preventDefault();
              addTypedValues(pasted);
            }
          }}
          onblur={(event) => {
            if (event.currentTarget.value.trim() !== "") {
              addTypedValues(event.currentTarget.value);
              event.currentTarget.value = "";
            }
          }}
        />
      </li>
    </ul>
  </div>
</div>
