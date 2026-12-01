<script lang="ts">
  // The relationship popup (RL-03): opens when a line is selected. Shows the two ends, the kind
  // (1:1, 1:N, N:1, RL-02) with a sentence saying what it means, whether each end is optional,
  // on delete and on update (RL-07), and Swap ends (one-to-one), Reset line and Delete. The ends
  // keep the order they had when the popup opened, so picking a kind never flips the header.
  import ArrowLeftRightIcon from "@lucide/svelte/icons/arrow-left-right";
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import RouteIcon from "@lucide/svelte/icons/route";
  import SparklesIcon from "@lucide/svelte/icons/sparkles";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import XIcon from "@lucide/svelte/icons/x";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import {
    type ColumnEnd,
    usePreviewDiagram,
  } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import {
    type ReferentialAction,
    referentialActions,
    type SampleRelationship,
  } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    relationship: SampleRelationship;
    /** The end shown on the left; the other end is on the right. */
    leftEnd: ColumnEnd;
    rightEnd: ColumnEnd;
    left: number;
    /** The popup is placed by its top edge, or by its bottom edge when it sits above the line. */
    top?: number;
    bottom?: number;
    /** Above the line the options open upward, so the kind bar stays where it was. */
    growsUpward: boolean;
    /** A hand-shaped line with more than two corners offers Tidy line. */
    canTidyLine: boolean;
    onTidyLine: () => void;
  };

  let {
    relationship,
    leftEnd,
    rightEnd,
    left,
    top,
    bottom,
    growsUpward,
    canTidyLine,
    onTidyLine,
  }: Props = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  type Cardinality = "1:1" | "1:N" | "N:1";
  const cardinalities: Cardinality[] = ["1:1", "1:N", "N:1"];

  const cardinality = $derived<Cardinality>(
    relationship.kind === "one_to_one"
      ? "1:1"
      : relationship.fromColumnId === leftEnd.columnId
        ? "N:1"
        : "1:N",
  );

  function endLabel(end: ColumnEnd) {
    const table = diagram.table(end.tableId);
    return {
      tableName: table?.name ?? "",
      columnName: diagram.column(end.tableId, end.columnId)?.name ?? "",
      color: table?.color ?? "blue",
      isOptional:
        end.columnId === relationship.fromColumnId
          ? relationship.fromOptional
          : relationship.toOptional,
      isForeignKey: end.columnId === relationship.fromColumnId,
    };
  }

  const leftLabel = $derived(endLabel(leftEnd));
  const rightLabel = $derived(endLabel(rightEnd));
  /**
   * The arrow shows which way the line's dashes flow: from the foreign key to the referenced
   * column, or the other way once reversed. Clicking it reverses the flow.
   */
  const isFlowingRight = $derived(
    (leftEnd.columnId === relationship.fromColumnId) !== Boolean(relationship.isFlowReversed),
  );
  const flowLabel = $derived(
    isFlowingRight
      ? messages.reverseRelationshipFlow(
          `${leftLabel.tableName}.${leftLabel.columnName}`,
          `${rightLabel.tableName}.${rightLabel.columnName}`,
        )
      : messages.reverseRelationshipFlow(
          `${rightLabel.tableName}.${rightLabel.columnName}`,
          `${leftLabel.tableName}.${leftLabel.columnName}`,
        ),
  );

  function chooseCardinality(choice: Cardinality) {
    const manyColumnId =
      choice === "1:1" ? null : choice === "N:1" ? leftEnd.columnId : rightEnd.columnId;
    diagram.setRelationshipCardinality(relationship.id, manyColumnId);
  }

  function toggleOptional(end: ColumnEnd) {
    if (end.columnId === relationship.fromColumnId) {
      diagram.updateRelationship(relationship.id, { fromOptional: !relationship.fromOptional });
    } else {
      diagram.updateRelationship(relationship.id, { toOptional: !relationship.toOptional });
    }
  }

  function actionFromSelect(value: string): ReferentialAction | null {
    return value === "" ? null : (value as ReferentialAction);
  }

  let popupElement = $state<HTMLDivElement | null>(null);

  // Opened from the keyboard (a column's Edit link): focus goes to the selected kind.
  $effect(() => {
    if (editor.isRelationshipPopupFocusWanted && popupElement) {
      editor.isRelationshipPopupFocusWanted = false;
      requestAnimationFrame(() =>
        popupElement?.querySelector<HTMLElement>("[role=radio][aria-checked=true]")?.focus(),
      );
    }
  });

  function close() {
    editor.closeRelationship();
  }

  const selectClass =
    "h-7 w-full rounded-md border bg-background px-1.5 font-mono text-[12px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none";
  const footerButton =
    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

{#snippet endChip(label: ReturnType<typeof endLabel>, end: ColumnEnd)}
  <div class="min-w-0 flex-1 rounded-md border bg-background px-2.5 py-1.5">
    <div class="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
      <span
        aria-hidden="true"
        class="size-2 shrink-0 rounded-full"
        style="background: var(--table-{label.color});"
      ></span>
      <span class="truncate">{label.tableName}</span>
    </div>
    <div class="truncate font-mono text-[13px] font-semibold text-blueprint">
      {label.columnName}
    </div>
    <button
      type="button"
      aria-pressed={label.isOptional}
      class="mt-1 rounded border px-1.5 font-mono text-[10.5px] text-muted-foreground hover:border-blueprint/50 aria-pressed:border-warning aria-pressed:bg-warning/10 aria-pressed:text-foreground"
      title={messages.optionalEndHint}
      aria-label="{label.isOptional
        ? messages.optionalEnd
        : messages.requiredEnd}: {label.tableName}.{label.columnName}"
      onclick={() => toggleOptional(end)}
    >
      {label.isOptional ? messages.optionalEnd : messages.requiredEnd}
    </button>
  </div>
{/snippet}

<div
  bind:this={popupElement}
  role="dialog"
  aria-label={messages.relationshipPopupLabel(
    `${leftLabel.tableName}.${leftLabel.columnName}`,
    `${rightLabel.tableName}.${rightLabel.columnName}`,
  )}
  data-canvas-control
  tabindex="-1"
  class="absolute z-30 flex {growsUpward
    ? 'flex-col-reverse'
    : 'flex-col'} {editor.isRelationshipPopupExpanded
    ? 'w-[22rem]'
    : 'w-auto'} max-w-[calc(100%-1.5rem)] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl"
  style="left: {left}px; {top === undefined ? '' : `top: ${top}px;`} {bottom === undefined
    ? ''
    : `bottom: ${bottom}px;`}"
  onpointerdown={(event) => event.stopPropagation()}
  onkeydown={(event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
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
          class="rounded px-2.5 py-0.5 font-mono text-[12.5px] text-muted-foreground hover:text-foreground aria-checked:bg-blueprint aria-checked:font-semibold aria-checked:text-primary-foreground"
          onclick={() => chooseCardinality(choice)}
        >
          {choice}
        </button>
      {/each}
    </div>
    <button
      type="button"
      class="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:text-blueprint"
      aria-expanded={editor.isRelationshipPopupExpanded}
      aria-controls="relationship-popup-details"
      title={editor.isRelationshipPopupExpanded ? messages.fewerOptions : messages.allOptions}
      onclick={() => editor.toggleRelationshipPopupExpanded()}
    >
      <SlidersHorizontalIcon aria-hidden="true" class="size-3.5" />
      <span class={editor.isRelationshipPopupExpanded ? "" : "sr-only"}>{messages.options}</span>
      <ChevronDownIcon
        aria-hidden="true"
        class="size-3.5 transition-transform {editor.isRelationshipPopupExpanded
          ? 'rotate-180'
          : ''}"
      />
    </button>
    <button
      type="button"
      class="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label={messages.closeRelationshipPopup}
      onclick={close}
    >
      <XIcon aria-hidden="true" class="size-4" />
    </button>
  </div>

  {#if editor.isRelationshipPopupExpanded}
    <div id="relationship-popup-details" class={growsUpward ? "border-b" : ""}>
      <div class="flex items-stretch gap-2 p-2.5 {growsUpward ? '' : 'border-t'}">
        {@render endChip(leftLabel, leftEnd)}
        <button
          type="button"
          class="flex w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          aria-label={flowLabel}
          title={flowLabel}
          data-flow-direction={isFlowingRight ? "right" : "left"}
          onclick={() => diagram.reverseRelationshipFlow(relationship.id)}
        >
          {#if isFlowingRight}
            <ArrowRightIcon aria-hidden="true" class="size-4" />
          {:else}
            <ArrowLeftIcon aria-hidden="true" class="size-4" />
          {/if}
        </button>
        {@render endChip(rightLabel, rightEnd)}
      </div>

      <div class="space-y-2.5 border-t bg-muted/50 p-2.5">
        <p class="text-[12.5px] leading-snug text-muted-foreground">
          {#if cardinality === "1:1"}
            {messages.cardinalityOneToOne(leftLabel.tableName, rightLabel.tableName)}
          {:else if cardinality === "N:1"}
            {messages.cardinalityManyToOne(leftLabel.tableName, rightLabel.tableName)}
          {:else}
            {messages.cardinalityManyToOne(rightLabel.tableName, leftLabel.tableName)}
          {/if}
        </p>

        <div class="grid grid-cols-2 gap-2">
          <label class="space-y-0.5">
            <span class="text-[11px] font-medium text-muted-foreground">{messages.onDelete}</span>
            <select
              class={selectClass}
              value={relationship.onDelete ?? ""}
              onchange={(event) =>
                diagram.updateRelationship(relationship.id, {
                  onDelete: actionFromSelect(event.currentTarget.value),
                })}
            >
              <option value="">{messages.referentialDefault}</option>
              {#each referentialActions as action (action)}
                <option value={action}>{messages.referentialActions[action]}</option>
              {/each}
            </select>
          </label>
          <label class="space-y-0.5">
            <span class="text-[11px] font-medium text-muted-foreground">{messages.onUpdate}</span>
            <select
              class={selectClass}
              value={relationship.onUpdate ?? ""}
              onchange={(event) =>
                diagram.updateRelationship(relationship.id, {
                  onUpdate: actionFromSelect(event.currentTarget.value),
                })}
            >
              <option value="">{messages.referentialDefault}</option>
              {#each referentialActions as action (action)}
                <option value={action}>{messages.referentialActions[action]}</option>
              {/each}
            </select>
          </label>
        </div>
      </div>

      <div class="flex items-center gap-1 border-t px-1.5 py-1">
        {#if relationship.kind === "one_to_one"}
          <button
            type="button"
            class="{footerButton} text-muted-foreground hover:text-foreground"
            title={messages.swapEndsHint}
            onclick={() => diagram.swapRelationshipEnds(relationship.id)}
          >
            <ArrowLeftRightIcon aria-hidden="true" class="size-3.5" />{messages.swapEnds}
          </button>
        {/if}
        {#if canTidyLine}
          <button
            type="button"
            class="{footerButton} text-muted-foreground hover:text-foreground"
            title={messages.tidyRelationshipLineHint}
            onclick={onTidyLine}
          >
            <SparklesIcon aria-hidden="true" class="size-3.5" />{messages.tidyRelationshipLine}
          </button>
        {/if}
        {#if relationship.bend || relationship.route}
          <button
            type="button"
            class="{footerButton} text-muted-foreground hover:text-foreground"
            onclick={() => diagram.resetRelationshipBend(relationship.id)}
          >
            <RouteIcon aria-hidden="true" class="size-3.5" />{messages.resetRelationshipLine}
          </button>
        {/if}
        <button
          type="button"
          class="{footerButton} ml-auto text-destructive hover:bg-destructive/10"
          onclick={() => {
            diagram.deleteRelationship(relationship.id);
            close();
          }}
        >
          <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteRelationship}
        </button>
      </div>
    </div>
  {/if}
</div>
