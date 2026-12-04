<script lang="ts">
  // An enum column's values under its row in the Tables list (CO-09.3), shared by the editor and
  // the design preview. Values are chips: Enter or a comma adds what was typed (pasting "a, b"
  // adds both), x removes a value, Backspace in the empty field removes the last one, and a chip
  // moves by dragging or Alt+Left/Right; a repeated value is refused with a message. With a named
  // enum type (PostgreSQL), its name is edited here too. The caller saves each change as one undo
  // step.
  import ListIcon from "@lucide/svelte/icons/list";
  import XIcon from "@lucide/svelte/icons/x";
  import { tick } from "svelte";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import { valuesWithMove, valuesWithTyped } from "./enum-values.ts";

  /** A named enum type the column uses, and how many columns share it. */
  export type NamedEnumField = {
    name: string;
    sharedColumnCount: number;
    /** Renames the enum; false when the name is taken. */
    onRename: (name: string) => boolean;
  };

  type Props = {
    columnId: string;
    columnName: string;
    values: string[];
    namedEnum?: NamedEnumField;
    isDisabled?: boolean;
    /** Saves the values; a promise settles once the saved values are back in `values`. */
    onValuesChange: (values: string[]) => void | Promise<void>;
  };

  let {
    columnId,
    columnName,
    values,
    namedEnum,
    isDisabled = false,
    onValuesChange,
  }: Props = $props();

  // The values as last changed here until the saved ones come back, so a second change made
  // before then builds on the first.
  let pendingValues = $state.raw<string[] | null>(null);
  const shownValues = $derived(pendingValues ?? values);

  let chipList = $state<HTMLUListElement | null>(null);
  /** While a chip is dragged: its index and the index it would drop at. */
  let chipDrag = $state<{ fromIndex: number; toIndex: number } | null>(null);

  async function saveValues(nextValues: string[]) {
    if (isDisabled) {
      return;
    }
    pendingValues = nextValues;
    await onValuesChange(nextValues);
    if (pendingValues === nextValues) {
      pendingValues = null;
    }
  }

  /** Adds the typed values (a comma separates several); a value already there is skipped. */
  function addTypedValues(text: string) {
    const typed = valuesWithTyped(shownValues, text);
    if (typed.repeatedValue !== null) {
      toast(messages.enumValueRepeated(typed.repeatedValue));
    }
    if (typed.values.length > shownValues.length) {
      void saveValues(typed.values);
    }
  }

  function moveValue(fromIndex: number, toIndex: number) {
    const reordered = valuesWithMove(shownValues, fromIndex, toIndex);
    if (reordered) {
      void saveValues(reordered);
    }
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
    if (event.button !== 0 || isDisabled) {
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
  data-enum-values={columnId}
>
  {#if namedEnum}
    <label class="flex items-center gap-1.5">
      <span class="text-[11px] font-medium text-muted-foreground">{messages.enumTypeName}</span>
      <input
        class="h-6 min-w-0 flex-1 rounded border bg-background px-1.5 font-mono text-[12px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
        value={namedEnum.name}
        spellcheck="false"
        aria-label={messages.enumTypeNameOf(columnName)}
        disabled={isDisabled}
        onchange={(event) => {
          const field = event.currentTarget;
          if (!namedEnum.onRename(field.value)) {
            toast(messages.enumNameTaken(field.value.trim()));
          }
          field.value = namedEnum.name;
        }}
      />
      {#if namedEnum.sharedColumnCount > 1}
        <span class="text-[11px] whitespace-nowrap text-muted-foreground">
          {messages.enumSharedBy(namedEnum.sharedColumnCount)}
        </span>
      {/if}
    </label>
  {/if}
  <div class="flex items-start gap-1.5">
    <ListIcon aria-hidden="true" class="mt-1 size-3.5 shrink-0 text-muted-foreground" />
    <ul
      bind:this={chipList}
      class="flex min-w-0 flex-1 flex-wrap items-center gap-1"
      aria-label={messages.enumValuesOf(columnName)}
    >
      {#each shownValues as value, index (value)}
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
            disabled={isDisabled}
            onclick={() => void saveValues(shownValues.filter((candidate) => candidate !== value))}
          >
            <XIcon aria-hidden="true" class="size-3" />
          </button>
        </li>
      {/each}
      <li class="min-w-24 flex-1">
        <input
          data-enum-value-input={columnId}
          class="h-6 w-full rounded border border-transparent bg-transparent px-1 font-mono text-[12px] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none"
          placeholder={messages.enumValuePlaceholder}
          spellcheck="false"
          autocomplete="off"
          aria-label={messages.addEnumValueTo(columnName)}
          disabled={isDisabled}
          onkeydown={(event) => {
            const field = event.currentTarget;
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              event.stopPropagation();
              addTypedValues(field.value);
              field.value = "";
            } else if (event.key === "Backspace" && field.value === "" && shownValues.length > 0) {
              event.preventDefault();
              void saveValues(shownValues.slice(0, -1));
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
