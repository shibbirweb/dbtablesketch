<script lang="ts">
  // A table on the canvas at the full level of detail (11-ui-architecture.md, Nodes and Anchors):
  // the shared table card (`canvas-ui/table-card`) with this sample table's values. Every row has
  // a connection dot on each side; dragging from one to another column draws a relationship
  // (RL-01). The canvas owns the gestures; this component reports them.
  import TableCard from "#lib/features/canvas-ui/table-card/table-card.svelte";
  import type {
    KeyIcon,
    TableCardColumn,
  } from "#lib/features/canvas-ui/table-card/table-card-model.ts";
  import { nameWithSchema } from "#lib/features/canvas-ui/name-with-schema.ts";
  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    table: SampleTable;
    /** The schema shown before the name (DB-09.3); none in the default schema. */
    schemaName: string | null;
    foreignKeyColumnIds: ReadonlySet<string>;
    relationshipCount: number;
    isSelected: boolean;
    /** True while a relationship is being drawn: every row shows its connection dots. */
    isConnecting: boolean;
    /** The row under the pointer while drawing, highlighted as the drop target. */
    connectionTargetColumnId: string | null;
    /** The canvas zoom, so connection dots stay the same size on screen. */
    zoom: number;
    /** Comments shown under the header and the rows (CO-12.3). */
    showsComments: boolean;
    /** Rows at the ends of the selected table's relationships (CV-09). */
    highlightedColumnIds: ReadonlySet<string>;
    /** The column the docs' Show on canvas led to (CO-16.2). */
    selectedColumnId: string | null;
    onNodePointerDown: (event: PointerEvent, tableId: string) => void;
    onConnectionStart: (event: PointerEvent, tableId: string, columnId: string) => void;
    onColumnDoubleClick: (tableId: string, columnId: string) => void;
    onSelectWithKeyboard: (tableId: string) => void;
    /** Shift+Enter and Shift+Space add the table to the selection or take it out (TH-04.2, D7). */
    onToggleWithKeyboard: (tableId: string) => void;
    /** Double-clicking the table shows it in the Tables list, opening its group (feature 15). */
    onTableDoubleClick: (tableId: string) => void;
    /** A corner or the header's side edge of the selected table starts resizing its width. */
    onResizeStart: (event: PointerEvent, tableId: string, edge: "left" | "right") => void;
    /** Double-clicking a corner fits the width to the content. */
    onFitWidth: (tableId: string) => void;
    /** An enum column's values (its own on MySQL, its enum type's on PostgreSQL). */
    enumValuesOf: (column: SampleColumn) => string[] | undefined;
    /** MySQL shows `unsigned` after a number type (feature 13). */
    isMysql: boolean;
    onToggleCollapsed: (tableId: string) => void;
    /** Focus mode or a search dims tables they leave out (features 27, 33). */
    isDimmed: boolean;
    /** Issues about this table (feature 29): a badge in the header opens the Issues panel. */
    issueCount: number;
    onIssueClick: () => void;
    onToggleLocked: (tableId: string) => void;
  };

  let {
    table,
    schemaName,
    foreignKeyColumnIds,
    relationshipCount,
    isSelected,
    isConnecting,
    connectionTargetColumnId,
    highlightedColumnIds,
    selectedColumnId,
    showsComments,
    zoom,
    onNodePointerDown,
    onConnectionStart,
    onColumnDoubleClick,
    onSelectWithKeyboard,
    onToggleWithKeyboard,
    onTableDoubleClick,
    onResizeStart,
    onFitWidth,
    enumValuesOf,
    isMysql,
    onToggleCollapsed,
    isDimmed,
    issueCount,
    onIssueClick,
    onToggleLocked,
  }: Props = $props();

  /** MySQL shows the values in the type, `enum('draft','paid')`; PostgreSQL the enum's name. */
  function typeText(column: SampleColumn): string {
    return column.enumValues
      ? `${column.type}(${column.enumValues.map((value) => `'${value}'`).join(",")})`
      : column.type;
  }

  function keyIconOf(column: SampleColumn): KeyIcon {
    if (column.keyType === "primary") {
      return "primary";
    }
    if (foreignKeyColumnIds.has(column.id)) {
      return "foreign";
    }
    return column.keyType === "unique" ? "unique" : column.keyType === "index" ? "index" : null;
  }

  const cardColumns = $derived(
    table.columns.map((column): TableCardColumn => {
      const enumValues = enumValuesOf(column);
      return {
        id: column.id,
        name: column.name,
        typeText: enumValues
          ? typeText(column)
          : `${column.type}${isMysql && column.isUnsigned ? "\u00a0unsigned" : ""}`,
        isNullable: column.isNullable,
        keyIcon: keyIconOf(column),
        comment: column.comment ?? "",
        hasComment: Boolean(column.comment),
        enumValues,
        enumTypeName: column.type,
        isAutoIncrement: column.isAutoIncrement,
        identity: column.identity,
        defaultValue: column.defaultValue,
        checks: column.checks?.map((check) => check.expression),
      };
    }),
  );
  /** Connection dots keep 10px on screen at any zoom, with a wider invisible hit area. */
  const handleSize = $derived(10 / zoom);
</script>

{#snippet connectionDot(column: TableCardColumn, handleSide: "left" | "right")}
  <!-- Pointer-only drag start; the keyboard way is the column's Link to menu. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <span
    data-connection-handle
    onpointerdown={(event) => onConnectionStart(event, table.id, column.id)}
    class="absolute top-1/2 -translate-y-1/2 cursor-crosshair rounded-full border-card bg-blueprint transition-opacity before:absolute before:-inset-[60%] before:content-[''] hover:scale-125 {isConnecting ||
    isSelected
      ? 'opacity-100'
      : 'opacity-0 group-hover/table:opacity-100'}"
    style="{handleSide}: {-handleSize /
      2}px; width: {handleSize}px; height: {handleSize}px; border-width: {2 / zoom}px;"
  ></span>
{/snippet}

<TableCard
  table={{
    id: table.id,
    name: table.name,
    schemaName,
    color: `var(--table-${table.color})`,
    comment: table.comment ?? "",
    hasComment: Boolean(table.comment),
    width: table.width,
    columnCount: table.columns.length,
    isCollapsed: Boolean(table.isCollapsed),
    isLocked: Boolean(table.isLocked),
  }}
  columns={cardColumns}
  {isSelected}
  {showsComments}
  {zoom}
  {highlightedColumnIds}
  {selectedColumnId}
  {connectionTargetColumnId}
  {isDimmed}
  {issueCount}
  canResize
  class="absolute focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:z-10"
  style="left: {table.x}px; top: {table.y}px;"
  attributes={{
    role: "button",
    tabindex: 0,
    "aria-pressed": isSelected,
    onpointerdown: (event) => onNodePointerDown(event, table.id),
    ondblclick: () => onTableDoubleClick(table.id),
    onkeydown: (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (event.shiftKey) {
          onToggleWithKeyboard(table.id);
        } else {
          onSelectWithKeyboard(table.id);
        }
      }
    },
  }}
  accessibleLabel={messages.tableNodeLabel(
    nameWithSchema(table.name, schemaName),
    table.columns.length,
    relationshipCount,
  )}
  {connectionDot}
  onColumnDoubleClick={(columnId) => onColumnDoubleClick(table.id, columnId)}
  onResizeStart={(event, edge) => onResizeStart(event, table.id, edge)}
  onFitWidth={() => onFitWidth(table.id)}
  {onIssueClick}
  onToggleLocked={() => onToggleLocked(table.id)}
  onToggleCollapsed={() => onToggleCollapsed(table.id)}
/>
