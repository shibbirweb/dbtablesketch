<script lang="ts">
  // Compare mode's changes as a list (VH-08.1): a table with a column for each side, the older one
  // on the left. It shows the changes the bar counts (VH-08.3), with the canvas's signs and colors,
  // and below an object that changed what changed in words. Only the rows near the view are in the
  // page (PF-01.3), so 2,000 tables stay quick.
  import { onMount, tick, untrack } from "svelte";

  import { changeSigns } from "#lib/features/canvas-ui/change-marks.ts";
  import type { CanvasPlace } from "#lib/features/shell/read-only-canvas.svelte";
  import { compareListMessages as labels } from "#lib/i18n/compare-list-messages.ts";

  import {
    changeListRows,
    listOffsets,
    listWindow,
    type ChangeListRow,
    type ObjectRow,
  } from "./change-list-rows.ts";
  import { createChangeWords, type SideText } from "./change-words.ts";
  import type { Comparison } from "./compare-marks.ts";

  type Props = {
    /** The same while the list is on the page. */
    comparison: Comparison;
    baseName: string;
    otherName: string;
    /** Whether the tables that are the same on both sides are listed too. */
    isUnchangedShown: boolean;
    /** The change stepped to last, which the list keeps in view; null before the first step. */
    currentChangeIndex: number | null;
    /** Where the list was scrolled to when it was last shown. */
    startScrollTop?: number;
    onScroll?: (scrollTop: number) => void;
    onShowOnCanvas: (place: CanvasPlace, changeIndex: number | null) => void;
  };

  let {
    comparison,
    baseName,
    otherName,
    isUnchangedShown,
    currentChangeIndex,
    startScrollTop = 0,
    onScroll,
    onShowOnCanvas,
  }: Props = $props();

  const words = $derived(createChangeWords(comparison));
  const rows = $derived(changeListRows(comparison, isUnchangedShown));

  // --- The rows near the view ---

  let scroller = $state<HTMLDivElement | null>(null);
  let scrollTop = $state(0);
  let viewHeight = $state(0);
  // Not reactive itself: `heightsVersion` is.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const measuredHeights = new Map<string, number>();
  let heightsVersion = $state(0);

  const offsets = $derived.by(() => {
    void heightsVersion;
    return listOffsets(rows, measuredHeights);
  });
  const drawn = $derived(listWindow(offsets, scrollTop, viewHeight));
  const drawnRows = $derived(rows.slice(drawn.start, drawn.end));

  const rowObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          let hasChanged = false;
          for (const { target } of entries) {
            const rowKey = (target as HTMLElement).dataset.rowKey;
            const height = target.getBoundingClientRect().height;
            if (rowKey && height > 0 && measuredHeights.get(rowKey) !== height) {
              measuredHeights.set(rowKey, height);
              hasChanged = true;
            }
          }
          if (hasChanged) {
            heightsVersion += 1;
          }
        });

  /** Measures a drawn row (an attachment), so the space for the rows not drawn stays right. */
  function measured(element: HTMLElement) {
    rowObserver?.observe(element);
    return () => rowObserver?.unobserve(element);
  }

  onMount(() => {
    const list = scroller!;
    const viewObserver = new ResizeObserver(() => (viewHeight = list.clientHeight));
    viewObserver.observe(list);
    viewHeight = list.clientHeight;
    if (startScrollTop > 0) {
      void tick().then(() => (list.scrollTop = startScrollTop));
    }
    return () => {
      viewObserver.disconnect();
      rowObserver?.disconnect();
    };
  });

  // --- Previous and Next ---

  $effect(() => {
    const changeIndex = currentChangeIndex;
    if (changeIndex !== null && scroller) {
      untrack(() => void bringIntoView(changeIndex));
    }
  });

  async function bringIntoView(changeIndex: number): Promise<void> {
    await tick();
    const position = rows.findIndex(
      (row) => row.type === "object" && row.changeIndex === changeIndex,
    );
    const row = rows[position];
    if (!scroller || !row) {
      return;
    }
    if (position < drawn.start || position >= drawn.end) {
      scroller.scrollTop = Math.max(0, offsets[position]! - viewHeight / 2);
      scrollTop = scroller.scrollTop;
      await tick();
    }
    scroller?.querySelector(`[data-row-key="${row.key}"]`)?.scrollIntoView({ block: "nearest" });
  }

  // --- What a row shows ---

  /** The side that says what happened and has the row's button: the older one for a removed object. */
  const sideWithMark = (row: ObjectRow) => (row.mark === "removed" ? "base" : "other");

  function linesOf(row: ObjectRow): string[] {
    const change = row.changeIndex === null ? undefined : comparison.changes[row.changeIndex];
    return change?.mark === "changed" ? words.changeLines(change.object) : [];
  }

  /** Where the row's object is on the canvas; an enum no column has is nowhere. */
  function placeOf(row: ObjectRow): CanvasPlace {
    const change = row.changeIndex === null ? undefined : comparison.changes[row.changeIndex];
    return change ? comparison.placeOf(change) : { objectIds: [row.object.id] };
  }

  /** A change is called as the bar calls it. */
  function describe(row: ObjectRow, text: SideText): string {
    const change = row.changeIndex === null ? undefined : comparison.changes[row.changeIndex];
    return change ? comparison.describe(change) : `${labels.kinds[row.object.kind]} ${text.name}`;
  }

  /** The heading row is row 1. */
  const rowNumber = (drawnPosition: number) => drawn.start + drawnPosition + 2;
</script>

{#snippet objectCell(row: ObjectRow, side: "base" | "other")}
  {@const text = words.sideText(row.object, side)}
  <td
    class="border-b px-3 py-1.5 align-top wrap-anywhere {side === 'other'
      ? 'border-l'
      : ''} {row.isInTable ? 'pl-7' : ''}"
  >
    {#if text}
      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {#if row.mark && side === sideWithMark(row)}
          <span
            data-list-sign={changeSigns[row.mark]}
            class="inline-flex w-3 shrink-0 justify-center font-mono font-bold text-(--change-color) before:content-[attr(data-list-sign)]"
            ><span class="sr-only">{labels.marks[row.mark]}</span></span
          >
        {/if}
        <span class="text-xs text-muted-foreground">{labels.kinds[row.object.kind]}</span>
        <span
          class="min-w-0 {row.isInTable ? '' : 'font-medium'} {row.mark === 'removed'
            ? 'line-through'
            : ''}">{text.name}</span
        >
        {#if text.detail}
          <span class="min-w-0 font-mono text-xs text-muted-foreground">{text.detail}</span>
        {/if}
        {#if side === sideWithMark(row)}
          {@const place = placeOf(row)}
          {#if place.objectIds.length > 0}
            <button
              type="button"
              class="ml-auto shrink-0 rounded px-1 font-mono text-xs text-blueprint hover:bg-blueprint-soft focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
              aria-label={labels.showObjectOnCanvas(describe(row, text))}
              onclick={() => onShowOnCanvas(place, row.changeIndex)}
            >
              {labels.showOnCanvas}
            </button>
          {/if}
        {/if}
      </div>
      {#if side === "other"}
        {#each linesOf(row) as line, lineIndex (lineIndex)}
          <p data-change-line class="mt-0.5 text-[13px]">{line}</p>
        {/each}
      {/if}
    {:else}
      <span class="sr-only">{labels.absent}</span>
    {/if}
  </td>
{/snippet}

{#snippet listRow(row: ChangeListRow, drawnPosition: number)}
  {#if row.type === "heading"}
    <tr data-row-key={row.key} aria-rowindex={rowNumber(drawnPosition)} {@attach measured}>
      <th
        colspan="2"
        scope="colgroup"
        class="border-b bg-muted px-3 py-1.5 text-left text-xs font-medium text-foreground"
        >{labels.sections[row.section]}</th
      >
    </tr>
  {:else}
    {@const isCurrent = row.changeIndex !== null && row.changeIndex === currentChangeIndex}
    <tr
      data-row-key={row.key}
      data-change={row.mark}
      aria-rowindex={rowNumber(drawnPosition)}
      aria-current={isCurrent ? "true" : undefined}
      class="scroll-mt-10 scroll-mb-2 {row.mark
        ? 'bg-[color-mix(in_oklab,var(--change-color)_12%,var(--card))]'
        : 'bg-card'} {isCurrent ? 'outline-2 -outline-offset-2 outline-blueprint' : ''}"
      {@attach measured}
    >
      {@render objectCell(row, "base")}
      {@render objectCell(row, "other")}
    </tr>
  {/if}
{/snippet}

<!-- The list scrolls with the keyboard, so it takes focus. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={scroller}
  role="region"
  aria-label={labels.list}
  tabindex="0"
  data-editor-region="compare-list"
  data-testid="compare-list"
  class="h-full overflow-y-auto bg-background focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
  onscroll={(event) => {
    scrollTop = event.currentTarget.scrollTop;
    onScroll?.(scrollTop);
  }}
>
  <table
    class="w-full table-fixed border-separate border-spacing-0 text-sm"
    aria-label={labels.list}
    aria-rowcount={rows.length + 1}
  >
    <thead>
      <tr aria-rowindex={1}>
        {#each [baseName, otherName] as sideName, sideIndex (sideIndex)}
          <th
            scope="col"
            class="sticky top-0 z-10 border-b bg-card px-3 py-2 text-left font-medium wrap-anywhere {sideIndex ===
            1
              ? 'border-l'
              : ''}">{sideName}</th
          >
        {/each}
      </tr>
    </thead>
    <tbody>
      {#if drawn.spaceAbove > 0}
        <tr aria-hidden="true"><td colspan="2" style="height: {drawn.spaceAbove}px;"></td></tr>
      {/if}
      {#each drawnRows as row, drawnPosition (row.key)}
        {@render listRow(row, drawnPosition)}
      {/each}
      {#if drawn.spaceBelow > 0}
        <tr aria-hidden="true"><td colspan="2" style="height: {drawn.spaceBelow}px;"></td></tr>
      {/if}
    </tbody>
  </table>
  {#if rows.length === 0}
    <p class="p-6 text-center text-sm text-muted-foreground">
      {isUnchangedShown ? labels.noTables : labels.nothingListed}
    </p>
  {/if}
</div>
