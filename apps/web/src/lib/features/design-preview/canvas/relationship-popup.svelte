<script lang="ts">
  // The relationship popup (RL-03): the shared popup view (`canvas-ui/relationship-popup-view`)
  // with this sample relationship. Opens when a line is selected. The ends keep the order they
  // had when the popup opened, so picking a kind never flips the header.
  import type { TableColorName as PaletteColorName } from "#lib/features/canvas/table-colors.ts";
  import RelationshipPopupView, {
    type PopupCardinality,
    type PopupEnd,
  } from "#lib/features/canvas-ui/relationship-popup-view.svelte";
  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import {
    type ColumnEnd,
    usePreviewDiagram,
  } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import type { SampleRelationship } from "#lib/features/design-preview/sample-schema.ts";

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

  const cardinality = $derived<PopupCardinality>(
    relationship.kind === "one_to_one"
      ? "1:1"
      : relationship.fromColumnId === leftEnd.columnId
        ? "N:1"
        : "1:N",
  );

  function popupEnd(end: ColumnEnd): PopupEnd {
    const table = diagram.table(end.tableId);
    const isForeignKey = end.columnId === relationship.fromColumnId;
    return {
      side: isForeignKey ? "from" : "to",
      tableName: table ? diagram.shownNameOf(table) : "",
      columnName: diagram.column(end.tableId, end.columnId)?.name ?? "",
      color: `var(--table-${table?.color ?? "blue"})`,
      isOptional: isForeignKey ? relationship.fromOptional : relationship.toOptional,
    };
  }

  /**
   * The arrow shows which way the line's dashes flow: from the foreign key to the referenced
   * column, or the other way once reversed. Clicking it reverses the flow.
   */
  const isFlowingRight = $derived(
    (leftEnd.columnId === relationship.fromColumnId) !== Boolean(relationship.isFlowReversed),
  );

  function chooseCardinality(choice: PopupCardinality) {
    const manyColumnId =
      choice === "1:1" ? null : choice === "N:1" ? leftEnd.columnId : rightEnd.columnId;
    diagram.setRelationshipCardinality(relationship.id, manyColumnId);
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
</script>

<RelationshipPopupView
  bind:element={popupElement}
  leftEnd={popupEnd(leftEnd)}
  rightEnd={popupEnd(rightEnd)}
  {cardinality}
  isOneToOne={relationship.kind === "one_to_one"}
  {isFlowingRight}
  onDelete={relationship.onDelete ?? null}
  onUpdate={relationship.onUpdate ?? null}
  lineColor={relationship.color?.startsWith("#") ? null : (relationship.color ?? null)}
  isExpanded={editor.isRelationshipPopupExpanded}
  {canTidyLine}
  isEditable={diagram.isSchemaEditable}
  canArrange
  canResetLine={Boolean(relationship.bend || relationship.route)}
  {left}
  {top}
  {bottom}
  {growsUpward}
  attributes={{ "data-canvas-control": "" }}
  onChooseCardinality={chooseCardinality}
  onToggleOptional={(end) =>
    diagram.updateRelationship(
      relationship.id,
      end.side === "from"
        ? { fromOptional: !relationship.fromOptional }
        : { toOptional: !relationship.toOptional },
    )}
  onReverseFlow={() => diagram.reverseRelationshipFlow(relationship.id)}
  onActionChange={(which, action) =>
    diagram.updateRelationship(
      relationship.id,
      which === "on_delete" ? { onDelete: action } : { onUpdate: action },
    )}
  onLineColorChange={(colorName) =>
    diagram.setRelationshipColor(relationship.id, colorName as PaletteColorName | null)}
  onToggleExpanded={() => editor.toggleRelationshipPopupExpanded()}
  onSwapEnds={() => diagram.swapRelationshipEnds(relationship.id)}
  {onTidyLine}
  onResetLine={() => diagram.resetRelationshipBend(relationship.id)}
  onDeleteRelationship={() => {
    diagram.deleteRelationship(relationship.id);
    close();
  }}
  onClose={close}
/>
