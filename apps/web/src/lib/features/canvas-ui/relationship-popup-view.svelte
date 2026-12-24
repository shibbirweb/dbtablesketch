<script lang="ts" module>
  export type PopupCardinality = "1:1" | "1:N" | "N:1";
  export type PopupReferentialAction =
    "cascade" | "restrict" | "set_null" | "set_default" | "no_action";
  /** One end as the popup shows it, on the left or the right. */
  export type PopupEnd = {
    /** The stored end it is: `from` holds the foreign key. */
    side: "from" | "to";
    tableName: string;
    columnName: string;
    /** A CSS color for the table's dot. */
    color: string;
    isOptional: boolean;
  };
</script>

<script lang="ts">
  // The relationship popup (RL-03, RL-04.2, the design preview's popup), shared by the preview and
  // the real canvas: a small bar with the kind (1:1, 1:N, N:1, RL-02), whose Options button shows
  // the two ends with whether each is optional and the flow arrow between them, a sentence saying
  // what the kind means, on delete and on update (RL-07), the line color (RL-13.1, when the canvas
  // passes `onLineColorChange`), Swap ends (one-to-one), Tidy line and
  // Reset line (a shaped line) and Delete. The arrow points the way the selected line's dashes
  // flow; clicking it reverses the flow (RL-04.2). Each canvas places it, holds its data and
  // passes what each control does.
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import ArrowLeftRightIcon from "@lucide/svelte/icons/arrow-left-right";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import RouteIcon from "@lucide/svelte/icons/route";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import SparklesIcon from "@lucide/svelte/icons/sparkles";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import XIcon from "@lucide/svelte/icons/x";
  import type { HTMLAttributes } from "svelte/elements";

  import { messages } from "#lib/i18n/en.ts";

  import { lineColorChoices } from "./line-colors.ts";

  type Props = {
    leftEnd: PopupEnd;
    rightEnd: PopupEnd;
    cardinality: PopupCardinality;
    isOneToOne: boolean;
    /** Whether the dashes flow from the left end to the right one. */
    isFlowingRight: boolean;
    onDelete: PopupReferentialAction | null;
    onUpdate: PopupReferentialAction | null;
    /** The line's color as a palette name, or null for Default (RL-13.1). */
    lineColor?: string | null;
    isExpanded: boolean;
    canTidyLine?: boolean;
    canResetLine: boolean;
    /** False while the diagram cannot be edited here: the controls are disabled. */
    isEditable?: boolean;
    /** Whether its line can be shaped, also while the schema waits (CM-04.7). */
    canArrange?: boolean;
    left: number;
    top?: number;
    bottom?: number;
    growsUpward: boolean;
    attributes?: HTMLAttributes<HTMLDivElement>;
    element?: HTMLDivElement | null;
    onChooseCardinality: (choice: PopupCardinality) => void;
    onToggleOptional: (end: PopupEnd) => void;
    onReverseFlow: () => void;
    onActionChange: (
      which: "on_delete" | "on_update",
      action: PopupReferentialAction | null,
    ) => void;
    /** Given, the expanded details offer the line color choice (RL-13.1). */
    onLineColorChange?: (colorName: string | null) => void;
    onToggleExpanded: () => void;
    onSwapEnds: () => void;
    onTidyLine?: () => void;
    onResetLine: () => void;
    onDeleteRelationship: () => void;
    onClose: () => void;
  };

  let {
    leftEnd,
    rightEnd,
    cardinality,
    isOneToOne,
    isFlowingRight,
    onDelete,
    onUpdate,
    lineColor = null,
    isExpanded,
    canTidyLine = false,
    canResetLine,
    isEditable = true,
    canArrange = isEditable,
    left,
    top,
    bottom,
    growsUpward,
    attributes = {},
    element = $bindable(null),
    onChooseCardinality,
    onToggleOptional,
    onReverseFlow,
    onActionChange,
    onLineColorChange,
    onToggleExpanded,
    onSwapEnds,
    onTidyLine,
    onResetLine,
    onDeleteRelationship,
    onClose,
  }: Props = $props();

  const cardinalities: PopupCardinality[] = ["1:1", "1:N", "N:1"];
  const referentialActions: PopupReferentialAction[] = [
    "cascade",
    "restrict",
    "set_null",
    "set_default",
    "no_action",
  ];

  const leftName = $derived(`${leftEnd.tableName}.${leftEnd.columnName}`);
  const rightName = $derived(`${rightEnd.tableName}.${rightEnd.columnName}`);
  const flowLabel = $derived(
    isFlowingRight
      ? messages.reverseRelationshipFlow(leftName, rightName)
      : messages.reverseRelationshipFlow(rightName, leftName),
  );

  function actionFromSelect(value: string): PopupReferentialAction | null {
    return value === "" ? null : (value as PopupReferentialAction);
  }

  const selectClass =
    "h-7 w-full rounded-md border bg-background px-1.5 font-mono text-[12px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60";
  const footerButton =
    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
</script>

{#snippet endChip(end: PopupEnd)}
  <div
    class="min-w-0 flex-1 rounded-md border bg-background px-2.5 py-1.5"
    data-popup-end={end.side}
  >
    <div class="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
      <span aria-hidden="true" class="size-2 shrink-0 rounded-full" style="background: {end.color};"
      ></span>
      <span class="truncate">{end.tableName}</span>
    </div>
    <div class="truncate font-mono text-[13px] font-semibold text-blueprint">
      {end.columnName}
    </div>
    <button
      type="button"
      aria-pressed={end.isOptional}
      class="mt-1 rounded border px-1.5 font-mono text-[10.5px] text-muted-foreground hover:border-blueprint/50 disabled:opacity-60 aria-pressed:border-warning aria-pressed:bg-warning/10 aria-pressed:text-foreground"
      title={messages.optionalEndHint}
      aria-label="{end.isOptional
        ? messages.optionalEnd
        : messages.requiredEnd}: {end.tableName}.{end.columnName}"
      disabled={!isEditable}
      onclick={() => onToggleOptional(end)}
    >
      {end.isOptional ? messages.optionalEnd : messages.requiredEnd}
    </button>
  </div>
{/snippet}

{#snippet lineColorSwatch(colorName: string | null, label: string, swatch: string | null)}
  <label
    class="relative flex size-5.5 cursor-pointer items-center justify-center rounded-full border border-transparent has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40 has-disabled:cursor-default has-disabled:opacity-60"
    title={label}
  >
    <input
      type="radio"
      name="relationship-line-color"
      value={colorName ?? ""}
      checked={lineColor === colorName}
      class="sr-only"
      onchange={() => onLineColorChange?.(colorName)}
    />
    <span class="sr-only">{label}</span>
    {#if swatch === null}
      <!-- Default: today's muted line color, crossed by a slash. -->
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        class="size-3.5 text-muted-foreground/70"
        data-line-color-swatch="default"
      >
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5" />
        <line x1="3" y1="13" x2="13" y2="3" stroke="currentColor" stroke-width="1.5" />
      </svg>
    {:else}
      <span
        aria-hidden="true"
        class="size-3.5 rounded-full"
        style="background: {swatch};"
        data-line-color-swatch={colorName}
      ></span>
    {/if}
  </label>
{/snippet}

<div
  {...attributes}
  bind:this={element}
  role="dialog"
  aria-label={messages.relationshipPopupLabel(leftName, rightName)}
  tabindex="-1"
  class="absolute z-30 flex {growsUpward ? 'flex-col-reverse' : 'flex-col'} {isExpanded
    ? 'w-[22rem]'
    : 'w-auto'} max-w-[calc(100%-1.5rem)] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl"
  style="left: {left}px; {top === undefined ? '' : `top: ${top}px;`} {bottom === undefined
    ? ''
    : `bottom: ${bottom}px;`}"
  onpointerdown={(event) => event.stopPropagation()}
  onkeydown={(event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  }}
>
  <div class="flex items-center gap-1 p-1.5">
    <div
      role="radiogroup"
      aria-label={messages.relationshipKind}
      class="flex rounded-md border bg-background p-0.5"
    >
      {#each cardinalities as choice (choice)}
        <button
          type="button"
          role="radio"
          aria-checked={cardinality === choice}
          disabled={!isEditable}
          class="rounded px-2.5 py-0.5 font-mono text-[12.5px] text-muted-foreground hover:text-foreground disabled:opacity-60 aria-checked:bg-blueprint aria-checked:font-semibold aria-checked:text-primary-foreground"
          onclick={() => onChooseCardinality(choice)}
        >
          {choice}
        </button>
      {/each}
    </div>
    <button
      type="button"
      class="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:text-blueprint"
      aria-expanded={isExpanded}
      aria-controls="relationship-popup-details"
      title={isExpanded ? messages.fewerOptions : messages.allOptions}
      onclick={onToggleExpanded}
    >
      <SlidersHorizontalIcon aria-hidden="true" class="size-3.5" />
      <span class={isExpanded ? "" : "sr-only"}>{messages.options}</span>
      <ChevronDownIcon
        aria-hidden="true"
        class="size-3.5 transition-transform {isExpanded ? 'rotate-180' : ''}"
      />
    </button>
    <button
      type="button"
      class="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label={messages.closeRelationshipPopup}
      onclick={onClose}
    >
      <XIcon aria-hidden="true" class="size-4" />
    </button>
  </div>

  {#if isExpanded}
    <div id="relationship-popup-details" class={growsUpward ? "border-b" : ""}>
      <div class="flex items-stretch gap-2 p-2.5 {growsUpward ? '' : 'border-t'}">
        {@render endChip(leftEnd)}
        <button
          type="button"
          class="flex w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60"
          aria-label={flowLabel}
          title={flowLabel}
          data-flow-direction={isFlowingRight ? "right" : "left"}
          disabled={!canArrange}
          onclick={onReverseFlow}
        >
          {#if isFlowingRight}
            <ArrowRightIcon aria-hidden="true" class="size-4" />
          {:else}
            <ArrowLeftIcon aria-hidden="true" class="size-4" />
          {/if}
        </button>
        {@render endChip(rightEnd)}
      </div>

      <div class="space-y-2.5 border-t bg-muted/50 p-2.5">
        <p class="text-[12.5px] leading-snug text-muted-foreground">
          {#if cardinality === "1:1"}
            {messages.cardinalityOneToOne(leftEnd.tableName, rightEnd.tableName)}
          {:else if cardinality === "N:1"}
            {messages.cardinalityManyToOne(leftEnd.tableName, rightEnd.tableName)}
          {:else}
            {messages.cardinalityManyToOne(rightEnd.tableName, leftEnd.tableName)}
          {/if}
        </p>

        <div class="grid grid-cols-2 gap-2">
          {#each [{ which: "on_delete", label: messages.onDelete, value: onDelete }, { which: "on_update", label: messages.onUpdate, value: onUpdate }] as const as field (field.which)}
            <label class="space-y-0.5">
              <span class="text-[11px] font-medium text-muted-foreground">{field.label}</span>
              <select
                class={selectClass}
                value={field.value ?? ""}
                disabled={!isEditable}
                onchange={(event) =>
                  onActionChange(field.which, actionFromSelect(event.currentTarget.value))}
              >
                <option value="">{messages.referentialDefault}</option>
                {#each referentialActions as action (action)}
                  <option value={action}>{messages.referentialActions[action]}</option>
                {/each}
              </select>
            </label>
          {/each}
        </div>

        {#if onLineColorChange}
          <fieldset class="space-y-0.5" disabled={!isEditable} data-line-color-choice>
            <legend class="text-[11px] font-medium text-muted-foreground">
              {messages.lineColor}
            </legend>
            <div class="flex flex-wrap gap-0.5 pt-0.5">
              {@render lineColorSwatch(null, messages.defaultLineColor, null)}
              {#each lineColorChoices as colorChoice (colorChoice.name)}
                {@render lineColorSwatch(colorChoice.name, colorChoice.label, colorChoice.swatch)}
              {/each}
            </div>
          </fieldset>
        {/if}
      </div>

      <div class="flex items-center gap-1 border-t px-1.5 py-1">
        {#if isOneToOne}
          <button
            type="button"
            class="{footerButton} text-muted-foreground hover:text-foreground"
            title={messages.swapEndsHint}
            disabled={!isEditable}
            onclick={onSwapEnds}
          >
            <ArrowLeftRightIcon aria-hidden="true" class="size-3.5" />{messages.swapEnds}
          </button>
        {/if}
        {#if canTidyLine}
          <button
            type="button"
            class="{footerButton} text-muted-foreground hover:text-foreground"
            title={messages.tidyRelationshipLineHint}
            disabled={!canArrange}
            onclick={onTidyLine}
          >
            <SparklesIcon aria-hidden="true" class="size-3.5" />{messages.tidyRelationshipLine}
          </button>
        {/if}
        {#if canResetLine}
          <button
            type="button"
            class="{footerButton} text-muted-foreground hover:text-foreground"
            disabled={!canArrange}
            onclick={onResetLine}
          >
            <RouteIcon aria-hidden="true" class="size-3.5" />{messages.resetRelationshipLine}
          </button>
        {/if}
        <button
          type="button"
          class="{footerButton} ml-auto text-destructive hover:bg-destructive/10"
          disabled={!isEditable}
          onclick={onDeleteRelationship}
        >
          <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteRelationship}
        </button>
      </div>
    </div>
  {/if}
</div>
