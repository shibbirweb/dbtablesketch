<script lang="ts">
  // A table on the canvas at the full level of detail (11-ui-architecture.md, Nodes and Anchors):
  // a colored header with the name, then one row per column with its key, name, type and `?` for
  // nullable. Every row has a connection dot on each side; dragging from one to another column
  // draws a relationship (RL-01). The canvas owns the gestures; this component reports them.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import LockIcon from "@lucide/svelte/icons/lock";
  import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";
  import FingerprintIcon from "@lucide/svelte/icons/fingerprint";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";

  import type { SampleColumn, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { columnRowHeight, commentLineHeight, tableHeaderHeight } from "./table-geometry.ts";

  type Props = {
    table: SampleTable;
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
    onNodePointerDown: (event: PointerEvent, tableId: string) => void;
    onConnectionStart: (event: PointerEvent, tableId: string, columnId: string) => void;
    onColumnDoubleClick: (tableId: string, columnId: string) => void;
    onSelectWithKeyboard: (tableId: string) => void;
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
    foreignKeyColumnIds,
    relationshipCount,
    isSelected,
    isConnecting,
    connectionTargetColumnId,
    highlightedColumnIds,
    showsComments,
    zoom,
    onNodePointerDown,
    onConnectionStart,
    onColumnDoubleClick,
    onSelectWithKeyboard,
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

  /** The corner marks of a selected table, which also resize its width from that side. */
  const corners = [
    { position: "-left-1 -top-1", edge: "left", cursor: "nwse-resize" },
    { position: "-right-1 -top-1", edge: "right", cursor: "nesw-resize" },
    { position: "-left-1 -bottom-1", edge: "left", cursor: "nesw-resize" },
    { position: "-right-1 -bottom-1", edge: "right", cursor: "nwse-resize" },
  ] as const;
  const handleSides = ["left", "right"] as const;
  /** Connection dots keep 10px on screen at any zoom, with a wider invisible hit area. */
  const handleSize = $derived(10 / zoom);
</script>

<div
  role="button"
  tabindex="0"
  data-table-node={table.id}
  aria-pressed={isSelected}
  onpointerdown={(event) => onNodePointerDown(event, table.id)}
  ondblclick={() => onTableDoubleClick(table.id)}
  onkeydown={(event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectWithKeyboard(table.id);
    }
  }}
  data-dimmed={isDimmed ? "" : undefined}
  data-locked={table.isLocked ? "" : undefined}
  class="group/table absolute rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm transition-[box-shadow,opacity] select-none {isDimmed
    ? 'opacity-25'
    : ''} hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:z-10 aria-pressed:border-blueprint aria-pressed:ring-2 aria-pressed:ring-blueprint/25"
  style="left: {table.x}px; top: {table.y}px; width: {table.width}px; --table-color: var(--table-{table.color});"
>
  <span class="sr-only">
    {messages.tableNodeLabel(table.name, table.columns.length, relationshipCount)}
  </span>
  <div
    aria-hidden="true"
    class="flex cursor-grab items-center gap-2 border-t-[3px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] px-3 active:cursor-grabbing {table.isCollapsed
      ? 'rounded-lg'
      : 'rounded-t-lg border-b'}"
    style="height: {tableHeaderHeight}px;"
  >
    <span class="truncate font-semibold text-foreground">{table.name}</span>
    {#if table.comment && !showsComments && !table.isCollapsed}
      <span class="ml-auto flex shrink-0" title={table.comment}>
        <MessageSquareIcon class="size-3 text-muted-foreground" />
      </span>
    {/if}
    {#if table.isCollapsed}
      <span class="ml-auto shrink-0 text-[11px] text-muted-foreground" data-collapsed-count>
        {messages.columnCount(table.columns.length)}
      </span>
    {/if}
    <!-- Pointer only, like the chevron: the Issues panel and the Inspector are the keyboard
         ways. -->
    {#if issueCount > 0}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <span
        data-issue-badge={table.id}
        title={messages.tableIssueBadge(issueCount)}
        class="flex shrink-0 cursor-pointer items-center gap-0.5 rounded px-0.5 text-[10px] text-warning hover:bg-accent {table.comment &&
        !showsComments &&
        !table.isCollapsed
          ? ''
          : 'ml-auto'}"
        onpointerdown={(event) => event.stopPropagation()}
        onclick={(event) => {
          event.stopPropagation();
          onIssueClick();
        }}
      >
        <TriangleAlertIcon class="size-3" />{issueCount}
      </span>
    {/if}
    {#if table.isLocked}
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <span
        data-lock-badge={table.id}
        title={messages.lockedTableHint}
        class="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground {issueCount >
          0 ||
        (table.comment && !showsComments && !table.isCollapsed)
          ? ''
          : 'ml-auto'}"
        onpointerdown={(event) => event.stopPropagation()}
        onclick={(event) => {
          event.stopPropagation();
          onToggleLocked(table.id);
        }}
      >
        <LockIcon class="size-3" />
      </span>
    {/if}
    <!-- Pointer only: the chevron collapses or expands the table (feature 24); the Inspector and
         the right-click menu are the other ways. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <span
      data-collapse-toggle={table.id}
      title={table.isCollapsed ? messages.expandTable : messages.collapseTable}
      class="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground {table.isCollapsed ||
      isSelected
        ? ''
        : 'opacity-0 group-hover/table:opacity-100'} {(table.comment &&
        !showsComments &&
        !table.isCollapsed) ||
      table.isCollapsed ||
      issueCount > 0 ||
      table.isLocked
        ? ''
        : 'ml-auto'}"
      onpointerdown={(event) => event.stopPropagation()}
      ondblclick={(event) => event.stopPropagation()}
      onclick={(event) => {
        event.stopPropagation();
        onToggleCollapsed(table.id);
      }}
    >
      <ChevronDownIcon
        class="size-3.5 transition-transform {table.isCollapsed ? '-rotate-90' : ''}"
      />
    </span>
  </div>
  {#if showsComments && table.comment}
    <div
      aria-hidden="true"
      title={table.comment}
      class="truncate border-b px-3 font-sans text-[11px] leading-[18px] text-muted-foreground italic"
      style="height: {commentLineHeight}px;"
    >
      {table.comment}
    </div>
  {/if}
  {#each table.isCollapsed ? [] : table.columns as column, index (column.id)}
    {@const isForeignKey = foreignKeyColumnIds.has(column.id)}
    <!-- Rows are hidden from assistive tech (the node's label names the table); the column
         editor in the Tables panel is the accessible way to edit and link columns. -->
    <div
      aria-hidden="true"
      data-column-row={column.id}
      data-table-id={table.id}
      ondblclick={(event) => {
        event.stopPropagation();
        onColumnDoubleClick(table.id, column.id);
      }}
      class="relative flex items-center gap-2 px-3 {index % 2 === 1
        ? 'bg-row-alternate'
        : ''} {index === table.columns.length - 1 && !(showsComments && column.comment)
        ? 'rounded-b-lg'
        : ''} {highlightedColumnIds.has(column.id)
        ? 'bg-blueprint-soft/70'
        : ''} {connectionTargetColumnId === column.id
        ? 'bg-blueprint-soft outline-2 -outline-offset-2 outline-blueprint'
        : ''}"
      style="height: {columnRowHeight}px;"
    >
      <span class="flex w-3.5 shrink-0 justify-center">
        {#if column.keyType === "primary"}
          <KeyRoundIcon class="size-3 text-key" />
        {:else if isForeignKey}
          <LinkIcon class="size-3 text-blueprint" />
        {:else if column.keyType === "unique"}
          <FingerprintIcon class="size-3 text-muted-foreground" />
        {:else if column.keyType === "index"}
          <ListTreeIcon class="size-3 text-muted-foreground" />
        {/if}
      </span>
      <span class="truncate text-foreground {column.keyType === 'primary' ? 'font-semibold' : ''}">
        {column.name}
      </span>
      {#if column.comment && !showsComments}
        <span class="flex shrink-0" title={column.comment}>
          <MessageSquareIcon class="size-3 text-muted-foreground" />
        </span>
      {/if}
      {#if column.isAutoIncrement}
        <span
          data-auto-increment
          class="shrink-0 rounded-[3px] bg-muted px-1 font-sans text-[9px] leading-[14px] font-semibold text-muted-foreground"
          title={messages.columnAttributes.autoIncrementBadge}>AI</span
        >
      {/if}
      {#if column.defaultValue}
        <!-- Just a marker, so the column name keeps its room; the tooltip has the value. -->
        <span
          data-default-value
          class="shrink-0 rounded-[3px] bg-muted px-1 font-sans text-[9px] leading-[14px] font-semibold text-muted-foreground"
          title={messages.columnAttributes.defaultBadge(column.defaultValue)}>=</span
        >
      {/if}
      {#if enumValuesOf(column)}
        {@const values = enumValuesOf(column) ?? []}
        <!-- An enum's type can be long: it is cut short, with every value in the tooltip. -->
        <span
          class="ml-auto flex max-w-1/2 min-w-0 shrink-0 text-muted-foreground"
          title={messages.enumValuesTooltip(column.type, values)}
        >
          <span class="truncate">{typeText(column)}</span>{#if column.isNullable}<span
              class="text-warning">?</span
            >{/if}
        </span>
      {:else}
        <span class="ml-auto shrink-0 text-muted-foreground">
          {column.type}{#if isMysql && column.isUnsigned}&nbsp;unsigned{/if}{#if column.isNullable}<span
              class="text-warning">?</span
            >{/if}
        </span>
      {/if}
      {#each handleSides as handleSide (handleSide)}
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
      {/each}
    </div>
    {#if showsComments && column.comment}
      <div
        aria-hidden="true"
        title={column.comment}
        class="truncate pr-3 pl-[2.375rem] font-sans text-[11px] leading-[16px] text-muted-foreground italic {index %
          2 ===
        1
          ? 'bg-row-alternate'
          : ''} {index === table.columns.length - 1 ? 'rounded-b-lg' : ''}"
        style="height: {commentLineHeight}px;"
      >
        {column.comment}
      </div>
    {/if}
  {/each}
  {#if isSelected && !table.isLocked}
    {#each handleSides as edge (edge)}
      <!-- Pointer-only: the header's side edges resize the width (the rows' edges hold the
           connection dots). -->
      <span
        aria-hidden="true"
        data-table-resize-edge={edge}
        class="absolute top-0 cursor-ew-resize"
        style="{edge}: {-3 / zoom}px; width: {6 / zoom}px; height: {tableHeaderHeight}px;"
        onpointerdown={(event) => onResizeStart(event, table.id, edge)}
        ondblclick={(event) => {
          event.stopPropagation();
          onFitWidth(table.id);
        }}
      ></span>
    {/each}
    {#each corners as corner (corner.position)}
      <span
        aria-hidden="true"
        data-table-resize-corner={corner.edge}
        title={messages.resizeTableWidth}
        class="absolute size-2 rounded-[2px] border border-blueprint bg-card before:absolute before:-inset-1.5 before:content-[''] {corner.position}"
        style="cursor: {corner.cursor};"
        onpointerdown={(event) => onResizeStart(event, table.id, corner.edge)}
        ondblclick={(event) => {
          event.stopPropagation();
          onFitWidth(table.id);
        }}
      ></span>
    {/each}
  {/if}
</div>
