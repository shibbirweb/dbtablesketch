<script lang="ts">
  // A table on the canvas as the design preview draws it (11-ui-architecture.md, Nodes, Anchors
  // and Design preview parity), shared by the preview and the real canvas: a colored header with
  // the name, then one row per column with its key icon, name, comment icon, attribute badges,
  // type and `?` for nullable. A selected table has the blue border and ring with a square mark
  // at each corner; the marks and the header's side edges resize its width (TB-11.3; the rows'
  // edges keep the connection dots), and double-clicking them fits the width (TB-11.4). Values
  // come in as plain props; each canvas passes its own connection dots (`connectionDot`) and
  // callbacks, and owns the gestures.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import FingerprintIcon from "@lucide/svelte/icons/fingerprint";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import LockIcon from "@lucide/svelte/icons/lock";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  import InfoTooltip from "#lib/components/info-tooltip.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import { columnRowHeight, commentLineHeight, tableHeaderHeight } from "../table-geometry.ts";
  import {
    tableHeaderTintPercent,
    type TableCardColumn,
    type TableCardTable,
  } from "./table-card-model.ts";
  import type { ResizeEdge } from "./table-width.ts";

  type Props = {
    table: TableCardTable;
    /** The rows drawn: every column, or only the key columns at the keys level. */
    columns: readonly TableCardColumn[];
    isSelected: boolean;
    /** Comments drawn under the header and the rows (CO-12.3). */
    showsComments: boolean;
    /** The canvas zoom, so the header's resize edges keep their size on screen. */
    zoom: number;
    /** Rows at the ends of highlighted lines (CV-09, RL-04). */
    highlightedColumnIds: ReadonlySet<string>;
    /** The row under the pointer while a line is drawn, the drop target. */
    connectionTargetColumnId?: string | null;
    /** The column selected in the Tables list (CO-17). */
    selectedColumnId?: string | null;
    isDimmed?: boolean;
    /** Issues about the table (CV-23): a badge in the header. */
    issueCount?: number;
    /** Whether the corner marks and header edges resize (an editable, unlocked table). */
    canResize: boolean;
    /** Extra classes and attributes for the card (its place, role and pointer handlers). */
    class?: string;
    style?: string;
    attributes?: HTMLAttributes<HTMLDivElement>;
    /** Read by assistive tech in place of the hidden rows. */
    accessibleLabel?: string;
    /** A row's connection dot on one side (RL-01, CV-19.1). */
    connectionDot?: Snippet<[TableCardColumn, ResizeEdge]>;
    /** More content inside the card (line anchors). */
    children?: Snippet;
    onColumnClick?: (columnId: string) => void;
    onColumnDoubleClick?: (columnId: string) => void;
    onResizeStart?: (event: PointerEvent, edge: ResizeEdge) => void;
    onFitWidth?: () => void;
    onIssueClick?: () => void;
    onToggleLocked?: () => void;
    /** The collapse chevron (TB-13), shown when given. */
    onToggleCollapsed?: () => void;
  };

  let {
    table,
    columns,
    isSelected,
    showsComments,
    zoom,
    highlightedColumnIds,
    connectionTargetColumnId = null,
    selectedColumnId = null,
    isDimmed = false,
    issueCount = 0,
    canResize,
    class: extraClass = "",
    style: extraStyle = "",
    attributes = {},
    accessibleLabel,
    connectionDot,
    children,
    onColumnClick,
    onColumnDoubleClick,
    onResizeStart,
    onFitWidth,
    onIssueClick,
    onToggleLocked,
    onToggleCollapsed,
  }: Props = $props();

  const hasCommentIcon = $derived(table.hasComment && !showsComments && !table.isCollapsed);
  const showsLockBadge = $derived(table.isLocked && onToggleLocked !== undefined);

  /** The corner marks of a selected table, which also resize its width from that side. */
  const corners = [
    { position: "-left-1 -top-1", edge: "left", cursor: "nwse-resize" },
    { position: "-right-1 -top-1", edge: "right", cursor: "nesw-resize" },
    { position: "-left-1 -bottom-1", edge: "left", cursor: "nesw-resize" },
    { position: "-right-1 -bottom-1", edge: "right", cursor: "nwse-resize" },
  ] as const;
  const handleSides = ["left", "right"] as const;
  const headerStyle = $derived(
    `height: ${tableHeaderHeight}px; background: color-mix(in oklab, var(--table-color) ${tableHeaderTintPercent(table.color)}%, var(--card));`,
  );

  function stopPropagation(event: Event) {
    event.stopPropagation();
  }

  function openIssues(event: MouseEvent) {
    event.stopPropagation();
    onIssueClick?.();
  }

  function toggleCollapsed(event: MouseEvent) {
    event.stopPropagation();
    onToggleCollapsed?.();
  }
  const commentIconClass =
    "nodrag flex shrink-0 cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none";
</script>

<!-- A comment icon opens its comment on hover, click, Enter and Space (NV-06.1). It is the one
     part of the header and rows that assistive tech reads, so Tab reaches it (D6 of the notes
     export and tooltips plan); every other part is hidden from it. It has no label of its own:
     the preview's card is a button named by its content, which would take the label in. Focus
     opens the tooltip, and the comment is then the icon's description. -->
{#snippet commentIcon(text: string, extraClass: string, dataAttribute: string)}
  <InfoTooltip {text} side="top" contentClass="max-w-72 font-sans">
    {#snippet trigger({ props })}
      <span
        {...props}
        role="note"
        class="{commentIconClass} {extraClass}"
        {...{ [dataAttribute]: "" }}
      >
        <MessageSquareIcon aria-hidden="true" class="size-3 text-muted-foreground" />
      </span>
    {/snippet}
  </InfoTooltip>
{/snippet}

<!-- Pointer only, like the chevron: the Issues panel and the Inspector are the keyboard ways.
     A canvas mounts a badge on every table with an issue while it pans (a dump with no index on
     its foreign keys badges most tables), so the badge is one span, its tags edge to edge so no
     whitespace text node stands between them, and the warning icon drawn inline as one path: the
     icon component's three paths joined, which draw the same pixels since they do not overlap. -->
<!-- prettier-ignore -->
{#snippet issueBadge()}<span
    aria-hidden="true"
    data-issue-badge={table.id}
    title={messages.tableIssueBadge(issueCount)}
    class="nodrag flex shrink-0 cursor-pointer items-center gap-0.5 rounded px-0.5 text-[10px] text-warning hover:bg-accent {hasCommentIcon
      ? ''
      : 'ml-auto'}"
    onpointerdown={stopPropagation}
    onclick={openIssues}
  ><svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="lucide-icon lucide lucide-triangle-exclamation-point size-3"
    ><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01" /></svg
    >{issueCount}</span
  >{/snippet}

{#snippet lockBadge()}
  <span
    aria-hidden="true"
    data-lock-badge={table.id}
    title={messages.lockedTableHint}
    class="nodrag flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground {issueCount >
      0 || hasCommentIcon
      ? ''
      : 'ml-auto'}"
    onpointerdown={(event) => event.stopPropagation()}
    onclick={(event) => {
      event.stopPropagation();
      onToggleLocked?.();
    }}
  >
    <LockIcon class="size-3" />
  </span>
{/snippet}

{#snippet selectionMarks()}
  {#if canResize}
    {#each handleSides as edge (edge)}
      <!-- Pointer-only: the header's side edges resize the width (the rows' edges hold the
           connection dots). -->
      <span
        aria-hidden="true"
        data-table-resize-edge={edge}
        class="nodrag absolute top-0 cursor-ew-resize"
        style="{edge}: {-3 / zoom}px; width: {6 / zoom}px; height: {tableHeaderHeight}px;"
        onpointerdown={(event) => onResizeStart?.(event, edge)}
        ondblclick={(event) => {
          event.stopPropagation();
          onFitWidth?.();
        }}
      ></span>
    {/each}
  {/if}
  {#each corners as corner (corner.position)}
    <span
      aria-hidden="true"
      data-table-corner-mark
      data-table-resize-corner={canResize ? corner.edge : undefined}
      title={canResize ? messages.resizeTableWidth : undefined}
      class="nodrag absolute size-2 rounded-[2px] border border-blueprint bg-card {canResize
        ? "before:absolute before:-inset-1.5 before:content-['']"
        : 'pointer-events-none'} {corner.position}"
      style={canResize ? `cursor: ${corner.cursor};` : undefined}
      onpointerdown={canResize ? (event) => onResizeStart?.(event, corner.edge) : undefined}
      ondblclick={canResize
        ? (event) => {
            event.stopPropagation();
            onFitWidth?.();
          }
        : undefined}
    ></span>
  {/each}
{/snippet}

<!-- The collapsed form, every table at the name-only level (PF-01.4): the header only, its tags
     edge to edge so no text node stands between them, and the chevron pointing right as a plain
     icon, the expanded card's chevron turned -90 degrees without a transform of its own. A canvas
     mounts hundreds of these while it pans, so every node left out counts. -->
<!-- prettier-ignore -->
{#snippet collapsedContent()}{#if accessibleLabel}<span class="sr-only">{accessibleLabel}</span
  >{/if}<div
    class="table-header flex cursor-grab items-center gap-2 rounded-lg border-t-[3px] border-t-(--table-color) px-3 active:cursor-grabbing"
    style={headerStyle}
  ><span aria-hidden="true" class="truncate font-semibold text-foreground" data-testid="table-name"
      >{table.name}</span
    ><span aria-hidden="true" class="ml-auto shrink-0 text-[11px] text-muted-foreground" data-collapsed-count
      >{messages.columnCount(table.columnCount)}</span
    >{#if issueCount > 0}{@render issueBadge()}{/if}{#if showsLockBadge}{@render lockBadge()}{/if}{#if onToggleCollapsed}<span
        aria-hidden="true"
        data-collapse-toggle={table.id}
        title={messages.expandTable}
        class="nodrag flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
        onpointerdown={stopPropagation}
        ondblclick={stopPropagation}
        onclick={toggleCollapsed}
      ><svg
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          class="lucide-icon lucide lucide-chevron-right size-3.5"
        ><path d="m9 18 6-6-6-6" /></svg
      ></span
    >{/if}</div
  >{@render children?.()}{#if isSelected && !table.isLocked}{@render selectionMarks()}{/if}{/snippet}

<div
  {...attributes}
  data-table-node={table.id}
  data-dimmed={isDimmed ? "" : undefined}
  data-locked={table.isLocked ? "" : undefined}
  class="group/table rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm transition-[box-shadow,opacity] select-none {isDimmed
    ? 'opacity-25'
    : ''} hover:shadow-md {isSelected
    ? 'border-blueprint ring-2 ring-blueprint/25'
    : ''} {extraClass}"
  style="{extraStyle} width: {table.width}px; --table-color: {table.color};"
>
  {#if table.isCollapsed}
    {@render collapsedContent()}
  {:else}
    {#if accessibleLabel}
      <span class="sr-only">{accessibleLabel}</span>
    {/if}
    <div
      class="table-header flex cursor-grab items-center gap-2 rounded-t-lg border-t-[3px] border-b border-t-(--table-color) px-3 active:cursor-grabbing"
      style={headerStyle}
    >
      <span
        aria-hidden="true"
        class="truncate font-semibold text-foreground"
        data-testid="table-name">{table.name}</span
      >
      {#if hasCommentIcon}
        {@render commentIcon(table.comment, "ml-auto", "data-table-comment-icon")}
      {/if}
      {#if issueCount > 0}
        {@render issueBadge()}
      {/if}
      {#if showsLockBadge}
        {@render lockBadge()}
      {/if}
      <!-- Pointer only: the chevron collapses or expands the table (TB-13); the Inspector and
           the right-click menu are the other ways. -->
      {#if onToggleCollapsed}
        <span
          aria-hidden="true"
          data-collapse-toggle={table.id}
          title={messages.collapseTable}
          class="nodrag flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground {isSelected
            ? ''
            : 'opacity-0 group-hover/table:opacity-100'} {hasCommentIcon ||
          issueCount > 0 ||
          table.isLocked
            ? ''
            : 'ml-auto'}"
          onpointerdown={stopPropagation}
          ondblclick={stopPropagation}
          onclick={toggleCollapsed}
        >
          <ChevronDownIcon class="size-3.5" />
        </span>
      {/if}
    </div>
    {#if showsComments && table.comment}
      <div
        aria-hidden="true"
        title={table.comment}
        class="truncate border-b px-3 font-sans text-[11px] leading-[18px] text-muted-foreground italic"
        style="height: {commentLineHeight}px;"
        data-table-comment
      >
        {table.comment}
      </div>
    {/if}
    {#each columns as column, rowPosition (column.id)}
      {@const isLastRow = rowPosition === columns.length - 1}
      {@const hasCommentLine = showsComments && column.comment !== ""}
      <!-- Rows are hidden from assistive tech (the card's label names the table), all but their
         comment icon; the Tables list is the accessible way to read, edit and link columns. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div
        data-column-row={column.id}
        data-table-id={table.id}
        onclick={onColumnClick ? () => onColumnClick(column.id) : undefined}
        ondblclick={onColumnDoubleClick
          ? (event) => {
              event.stopPropagation();
              onColumnDoubleClick(column.id);
            }
          : undefined}
        class="relative flex items-center gap-2 px-3 {rowPosition % 2 === 1
          ? 'bg-row-alternate'
          : ''} {isLastRow && !hasCommentLine ? 'rounded-b-lg' : ''} {highlightedColumnIds.has(
          column.id,
        )
          ? 'is-relationship-end bg-blueprint-soft/70'
          : ''} {connectionTargetColumnId === column.id
          ? 'bg-blueprint-soft outline-2 -outline-offset-2 outline-blueprint'
          : ''} {selectedColumnId === column.id
          ? 'bg-blueprint-soft outline-1 -outline-offset-1 outline-blueprint/60'
          : ''}"
        style="height: {columnRowHeight}px;"
      >
        <span aria-hidden="true" class="flex w-3.5 shrink-0 justify-center">
          {#if column.keyIcon === "primary"}
            <KeyRoundIcon class="size-3 text-key" data-key-icon="primary" />
          {:else if column.keyIcon === "foreign"}
            <LinkIcon class="size-3 text-blueprint" data-key-icon="foreign" />
          {:else if column.keyIcon === "unique"}
            <FingerprintIcon class="size-3 text-muted-foreground" data-key-icon="unique" />
          {:else if column.keyIcon === "index"}
            <ListTreeIcon class="size-3 text-muted-foreground" data-key-icon="index" />
          {/if}
        </span>
        <span
          aria-hidden="true"
          class="truncate text-foreground {column.keyIcon === 'primary' ? 'font-semibold' : ''}"
        >
          {column.name}
        </span>
        {#if column.hasComment && !showsComments}
          {@render commentIcon(column.comment, "", "data-column-comment-icon")}
        {/if}
        {#if column.isAutoIncrement}
          <span
            aria-hidden="true"
            data-auto-increment
            class="shrink-0 rounded-[3px] bg-muted px-1 font-sans text-[9px] leading-[14px] font-semibold text-muted-foreground"
            title={messages.columnAttributes.autoIncrementBadge}>AI</span
          >
        {/if}
        {#if column.defaultValue}
          <!-- Just a marker, so the column name keeps its room; the tooltip has the value. -->
          <span
            aria-hidden="true"
            data-default-value
            class="shrink-0 rounded-[3px] bg-muted px-1 font-sans text-[9px] leading-[14px] font-semibold text-muted-foreground"
            title={messages.columnAttributes.defaultBadge(column.defaultValue)}>=</span
          >
        {/if}
        {#if column.enumValues}
          <!-- An enum's type can be long: it is cut short, with every value in the tooltip. -->
          <span
            aria-hidden="true"
            class="ml-auto flex max-w-1/2 min-w-0 shrink-0 text-muted-foreground"
            title={messages.enumValuesTooltip(column.enumTypeName ?? "", column.enumValues)}
            data-testid="column-type"
          >
            <span class="truncate">{column.typeText}</span>{#if column.isNullable}<span
                class="text-warning">?</span
              >{/if}
          </span>
        {:else}
          <span
            aria-hidden="true"
            class="ml-auto shrink-0 text-muted-foreground"
            data-testid="column-type"
          >
            {column.typeText}{#if column.isNullable}<span class="text-warning">?</span>{/if}
          </span>
        {/if}
        {#if connectionDot}
          {#each handleSides as handleSide (handleSide)}
            {@render connectionDot(column, handleSide)}
          {/each}
        {/if}
      </div>
      {#if hasCommentLine}
        <div
          aria-hidden="true"
          title={column.comment}
          class="truncate pr-3 pl-[2.375rem] font-sans text-[11px] leading-[16px] text-muted-foreground italic {rowPosition %
            2 ===
          1
            ? 'bg-row-alternate'
            : ''} {isLastRow ? 'rounded-b-lg' : ''}"
          style="height: {commentLineHeight}px;"
          data-column-comment-line
        >
          {column.comment}
        </div>
      {/if}
    {/each}
    {@render children?.()}
    {#if isSelected && !table.isLocked}
      {@render selectionMarks()}
    {/if}
  {/if}
</div>
