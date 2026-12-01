<script lang="ts">
  // The relationship popup (RL-03.1, 11-ui-architecture.md, Interaction rules): opens when a line
  // is selected, as a small bar with the kind (1:1, 1:N, N:1, read from the ends as shown, RL-02);
  // its Options button shows the two ends with whether each is optional, a sentence saying what
  // the kind means, on delete and on update (RL-07), Swap ends (one-to-one), Reset line (a bent
  // line, RL-09.2) and Delete. The choice to show the options is remembered. The ends keep the
  // order they had when the popup opened (the table further left first), so picking a kind
  // never flips them. Every change is one undo step through RelationshipActions. The canvas
  // places the popup (relationship-popup-placement.ts, RL-03.2).
  import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
  import ArrowLeftRightIcon from "@lucide/svelte/icons/arrow-left-right";
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import RouteIcon from "@lucide/svelte/icons/route";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import XIcon from "@lucide/svelte/icons/x";
  import type { Id, ReferentialAction, Relationship, Table } from "@dbtablesketch/core-protocol";
  import { untrack } from "svelte";

  import { useRelationshipActions } from "#lib/commands/relationship-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import {
    cardinalities,
    cardinalityOf,
    cardinalityOperations,
    type Cardinality,
    type LeftEnd,
  } from "./relationship-kinds.ts";
  import { tableColorStyle } from "./table-colors.ts";

  type Props = {
    session: CoreSession;
    index: DiagramIndex;
    relationshipId: Id;
    left: number;
    /** By the top edge, or by the bottom edge when the popup sits above the line. */
    top?: number;
    bottom?: number;
    /** Above the line the options open upward, so the kind bar stays where it was. */
    growsUpward: boolean;
    /** Whether the line was dragged, so Reset line shows (RL-09.2). */
    hasBend: boolean;
  };

  let { session, index, relationshipId, left, top, bottom, growsUpward, hasBend }: Props = $props();

  const actions = useRelationshipActions();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const referentialActions: ReferentialAction[] = [
    "cascade",
    "restrict",
    "set_null",
    "set_default",
    "no_action",
  ];

  let relationship = $state.raw<Relationship | null>(null);
  let tables = $state.raw<ReadonlyMap<Id, Table>>(new Map());
  /**
   * The table and column shown on the left, chosen when the popup opens for a relationship; the
   * stored ends may swap later (a kind change), the shown ones stay.
   */
  let leftColumn = $state<{ tableId: Id; columnId: Id } | null>(null);
  let shownRelationshipId: Id | null = null;

  async function load(wantedId: Id) {
    const detail = await actions.relationship(wantedId);
    if (!detail || wantedId !== relationshipId) {
      return;
    }
    const tableIds = [...new Set([detail.from.table_id, detail.to.table_id])];
    const loaded = await Promise.all(
      tableIds.map((tableId) => session.objectDetail(tableId).catch(() => null)),
    );
    if (wantedId !== relationshipId) {
      return;
    }
    tables = new Map(
      loaded.flatMap((object) =>
        object?.kind === "table" ? [[object.table.id, object.table]] : [],
      ),
    );
    if (shownRelationshipId !== wantedId) {
      shownRelationshipId = wantedId;
      const fromX = index.get(detail.from.table_id)?.x ?? 0;
      const toX = index.get(detail.to.table_id)?.x ?? 0;
      const shownLeft = fromX <= toX ? detail.from : detail.to;
      leftColumn = { tableId: shownLeft.table_id, columnId: shownLeft.column_ids[0]! };
    }
    relationship = detail;
  }

  // Loaded when the popup opens and after every change, so it shows what the core holds.
  $effect(() => {
    const wantedId = relationshipId;
    void session.revision;
    untrack(() => void load(wantedId));
  });

  type EndLabel = {
    side: "from" | "to";
    tableName: string;
    columnName: string;
    color: string | null;
    isOptional: boolean;
  };

  function endLabel(current: Relationship, side: "from" | "to"): EndLabel {
    const end = current[side];
    const table = tables.get(end.table_id);
    const columnNames = end.column_ids.map(
      (columnId) => table?.columns.find((column) => column.id === columnId)?.name ?? "",
    );
    return {
      side,
      tableName: table?.name ?? index.get(end.table_id)?.name ?? "",
      columnName: columnNames.join(", "),
      color: table?.color ?? null,
      isOptional: side === "from" ? current.from_optional : current.to_optional,
    };
  }

  /** Which stored end is on the left now. */
  const leftEnd = $derived<LeftEnd>(
    relationship &&
      leftColumn &&
      !(
        relationship.from.table_id === leftColumn.tableId &&
        relationship.from.column_ids[0] === leftColumn.columnId
      )
      ? "to"
      : "from",
  );
  const leftLabel = $derived(relationship ? endLabel(relationship, leftEnd) : null);
  const rightLabel = $derived(
    relationship ? endLabel(relationship, leftEnd === "from" ? "to" : "from") : null,
  );
  const cardinality = $derived(relationship ? cardinalityOf(relationship, leftEnd) : "N:1");

  function chooseCardinality(choice: Cardinality) {
    if (relationship && cardinalityOperations(relationship, choice, leftEnd).length > 0) {
      void actions.setCardinality(relationship, choice, leftEnd);
    }
  }

  function actionFromSelect(value: string): ReferentialAction | null {
    return value === "" ? null : (value as ReferentialAction);
  }

  function close() {
    selection.clear();
  }

  const selectClass =
    "h-7 w-full rounded-md border bg-background px-1.5 font-mono text-[12px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none disabled:opacity-60";
  const footerButton =
    "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
</script>

{#snippet endChip(label: EndLabel)}
  <div
    class="min-w-0 flex-1 rounded-md border bg-background px-2.5 py-1.5"
    data-popup-end={label.side}
  >
    <div class="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
      <span
        aria-hidden="true"
        class="size-2 shrink-0 rounded-full"
        style="background: {tableColorStyle(label.color)};"
      ></span>
      <span class="truncate">{label.tableName}</span>
    </div>
    <div class="truncate font-mono text-[13px] font-semibold text-blueprint">
      {label.columnName}
    </div>
    <button
      type="button"
      aria-pressed={label.isOptional}
      class="mt-1 rounded border px-1.5 font-mono text-[10.5px] text-muted-foreground hover:border-blueprint/50 disabled:opacity-60 aria-pressed:border-warning aria-pressed:bg-warning/10 aria-pressed:text-foreground"
      title={messages.optionalEndHint}
      aria-label="{label.isOptional
        ? messages.optionalEnd
        : messages.requiredEnd}: {label.tableName}.{label.columnName}"
      disabled={!actions.isEditable}
      onclick={() =>
        relationship && void actions.setOptional(relationship, label.side, !label.isOptional)}
    >
      {label.isOptional ? messages.optionalEnd : messages.requiredEnd}
    </button>
  </div>
{/snippet}

{#if relationship && leftLabel && rightLabel}
  <div
    role="dialog"
    aria-label={messages.relationshipPopupLabel(
      `${leftLabel.tableName}.${leftLabel.columnName}`,
      `${rightLabel.tableName}.${rightLabel.columnName}`,
    )}
    tabindex="-1"
    data-testid="relationship-popup"
    class="absolute z-30 flex {growsUpward
      ? 'flex-col-reverse'
      : 'flex-col'} {layout.isRelationshipPopupExpanded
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
            disabled={!actions.isEditable}
            class="rounded px-2.5 py-0.5 font-mono text-[12.5px] text-muted-foreground hover:text-foreground disabled:opacity-60 aria-checked:bg-blueprint aria-checked:font-semibold aria-checked:text-primary-foreground"
            onclick={() => chooseCardinality(choice)}
          >
            {choice}
          </button>
        {/each}
      </div>
      <button
        type="button"
        class="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:text-blueprint"
        aria-expanded={layout.isRelationshipPopupExpanded}
        aria-controls="relationship-popup-details"
        title={layout.isRelationshipPopupExpanded ? messages.fewerOptions : messages.allOptions}
        onclick={() => layout.toggleRelationshipPopupExpanded()}
      >
        <SlidersHorizontalIcon aria-hidden="true" class="size-3.5" />
        <span class={layout.isRelationshipPopupExpanded ? "" : "sr-only"}>{messages.options}</span>
        <ChevronDownIcon
          aria-hidden="true"
          class="size-3.5 transition-transform {layout.isRelationshipPopupExpanded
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

    {#if layout.isRelationshipPopupExpanded}
      <div id="relationship-popup-details" class={growsUpward ? "border-b" : ""}>
        <div class="flex items-stretch gap-2 p-2.5 {growsUpward ? '' : 'border-t'}">
          {@render endChip(leftLabel)}
          <span class="flex items-center text-muted-foreground" aria-hidden="true">
            <ArrowRightIcon class="size-4" />
          </span>
          {@render endChip(rightLabel)}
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
            {#each [{ which: "on_delete", label: messages.onDelete }, { which: "on_update", label: messages.onUpdate }] as const as field (field.which)}
              <label class="space-y-0.5">
                <span class="text-[11px] font-medium text-muted-foreground">{field.label}</span>
                <select
                  class={selectClass}
                  value={relationship[field.which] ?? ""}
                  disabled={!actions.isEditable}
                  onchange={(event) =>
                    relationship &&
                    void actions.setAction(
                      relationship,
                      field.which,
                      actionFromSelect(event.currentTarget.value),
                    )}
                >
                  <option value="">{messages.referentialDefault}</option>
                  {#each referentialActions as action (action)}
                    <option value={action}>{messages.referentialActions[action]}</option>
                  {/each}
                </select>
              </label>
            {/each}
          </div>
        </div>

        <div class="flex items-center gap-1 border-t px-1.5 py-1">
          {#if relationship.kind === "one_to_one"}
            <button
              type="button"
              class="{footerButton} text-muted-foreground hover:text-foreground"
              title={messages.swapEndsHint}
              disabled={!actions.isEditable}
              onclick={() => relationship && void actions.swapEnds(relationship.id)}
            >
              <ArrowLeftRightIcon aria-hidden="true" class="size-3.5" />{messages.swapEnds}
            </button>
          {/if}
          {#if hasBend}
            <button
              type="button"
              class="{footerButton} text-muted-foreground hover:text-foreground"
              disabled={!actions.isEditable}
              onclick={() => relationship && void actions.setBend(relationship.id, null)}
            >
              <RouteIcon aria-hidden="true" class="size-3.5" />{messages.resetRelationshipLine}
            </button>
          {/if}
          <button
            type="button"
            class="{footerButton} ml-auto text-destructive hover:bg-destructive/10"
            disabled={!actions.isEditable}
            onclick={() => relationship && void actions.deleteRelationship(relationship.id)}
          >
            <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteRelationship}
          </button>
        </div>
      </div>
    {/if}
  </div>
{/if}
