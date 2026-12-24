<script lang="ts">
  // The relationship popup (RL-03.1, 11-ui-architecture.md, Interaction rules): opens when a line
  // is selected, as a small bar with the kind (1:1, 1:N, N:1, read from the ends as shown, RL-02);
  // its Options button shows the two ends with whether each is optional, a sentence saying what
  // the kind means, on delete and on update (RL-07), Swap ends (one-to-one), Tidy line (a
  // hand-shaped line with more than 2 corners, RL-12.5), Reset line (a bent or hand-shaped line,
  // RL-09.2, RL-12.6) and Delete, and between the ends the arrow that reverses the line's flow
  // (RL-04.2), and the line color (RL-13.1). It is the shared popup view (`canvas-ui/relationship-popup-view`) with the core's
  // data. The choice to show the options is remembered. The ends keep the
  // order they had when the popup opened (the table further left first), so picking a kind
  // never flips them. Every change is one undo step through RelationshipActions. The canvas
  // places the popup (relationship-popup-placement.ts, RL-03.2).
  import type { Id, Relationship, Table } from "@dbtablesketch/core-protocol";
  import { untrack } from "svelte";

  import { useRelationshipActions } from "#lib/commands/relationship-actions.svelte.ts";
  import RelationshipPopupView, {
    type PopupEnd,
  } from "#lib/features/canvas-ui/relationship-popup-view.svelte";
  import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import {
    cardinalityOf,
    cardinalityOperations,
    type Cardinality,
    type LeftEnd,
  } from "./relationship-kinds.ts";
  import {
    tableColorHex,
    tableColorName,
    tableColorStyle,
    type TableColorName,
  } from "./table-colors.ts";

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
    /** A hand-shaped line with more than two corners offers Tidy line (RL-12.5). */
    canTidyLine: boolean;
    onTidyLine: () => void;
    /** Whether the line was bent or shaped by hand, so Reset line shows (RL-09.2, RL-12.6). */
    canResetLine: boolean;
    /** Whether the line's dashes flow from the referenced column to the foreign key (RL-04.2). */
    isFlowReversed: boolean;
  };

  let {
    session,
    index,
    relationshipId,
    left,
    top,
    bottom,
    growsUpward,
    canTidyLine,
    onTidyLine,
    canResetLine,
    isFlowReversed,
  }: Props = $props();

  const actions = useRelationshipActions();
  const layout = useLayoutState();
  const selection = useSelectionState();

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

  function endLabel(current: Relationship, side: "from" | "to"): PopupEnd {
    const end = current[side];
    const table = tables.get(end.table_id);
    const columnNames = end.column_ids.map(
      (columnId) => table?.columns.find((column) => column.id === columnId)?.name ?? "",
    );
    return {
      side,
      tableName: shownNameOf(index.get(end.table_id)),
      columnName: columnNames.join(", "),
      color: tableColorStyle(table?.color ?? null),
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

  function close() {
    selection.clear();
  }

  let popupElement = $state<HTMLDivElement | null>(null);

  // Opened from the keyboard (a column's Edit link, TH-04.1): focus goes to the selected kind, as
  // in the design preview (`design-preview/canvas/relationship-popup.svelte`).
  $effect(() => {
    if (layout.isRelationshipPopupFocusWanted && popupElement) {
      layout.isRelationshipPopupFocusWanted = false;
      requestAnimationFrame(() =>
        popupElement?.querySelector<HTMLElement>("[role=radio][aria-checked=true]")?.focus(),
      );
    }
  });
</script>

{#if relationship && leftLabel && rightLabel}
  <RelationshipPopupView
    bind:element={popupElement}
    leftEnd={leftLabel}
    rightEnd={rightLabel}
    {cardinality}
    isOneToOne={relationship.kind === "one_to_one"}
    isFlowingRight={(leftEnd === "from") !== isFlowReversed}
    onDelete={relationship.on_delete}
    onUpdate={relationship.on_update}
    lineColor={tableColorName(relationship.color ?? null) ?? null}
    isExpanded={layout.isRelationshipPopupExpanded}
    {canTidyLine}
    {canResetLine}
    isEditable={actions.isEditable}
    canArrange={actions.canArrange}
    {left}
    {top}
    {bottom}
    {growsUpward}
    attributes={{ "data-testid": "relationship-popup" }}
    onChooseCardinality={chooseCardinality}
    onToggleOptional={(end) =>
      relationship && void actions.setOptional(relationship, end.side, !end.isOptional)}
    onReverseFlow={() =>
      relationship && void actions.setFlowReversed(relationship.id, !isFlowReversed)}
    onActionChange={(which, action) =>
      relationship && void actions.setAction(relationship, which, action)}
    onLineColorChange={(colorName) =>
      relationship &&
      void actions.setColor(
        relationship,
        colorName ? tableColorHex(colorName as TableColorName) : null,
      )}
    onToggleExpanded={() => layout.toggleRelationshipPopupExpanded()}
    onSwapEnds={() => relationship && void actions.swapEnds(relationship.id)}
    {onTidyLine}
    onResetLine={() => relationship && void actions.setBend(relationship.id, null)}
    onDeleteRelationship={() => relationship && void actions.deleteRelationship(relationship.id)}
    onClose={close}
  />
{/if}
