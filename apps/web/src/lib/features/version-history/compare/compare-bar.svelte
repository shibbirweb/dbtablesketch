<script lang="ts">
  // The bar above two compared versions (VH-05.2, VH-05.3): what is compared, how much was added,
  // changed and removed, each beside the sign and color it is drawn with, so the counts are the
  // legend, then Previous and Next through the changes and Exit compare. It wraps on a narrow
  // screen and hides nothing.
  import ChevronLeftIcon from "@lucide/svelte/icons/chevron-left";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import GitCompareIcon from "@lucide/svelte/icons/git-compare";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import {
    changeColor,
    changeSigns,
    type ChangeMark,
  } from "#lib/features/canvas-ui/change-marks.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  type Props = {
    baseName: string;
    otherName: string;
    /** Whether the versions are still being read and compared. */
    isComparing: boolean;
    /** How many changes of each kind; null until the versions are compared. */
    counts: Record<ChangeMark, number> | null;
    /** The change stepped to last, from 0, with its words; null before the first step. */
    currentChange: { index: number; text: string } | null;
    onPrevious: () => void;
    onNext: () => void;
    onExit: () => void;
  };

  let {
    baseName,
    otherName,
    isComparing,
    counts,
    currentChange,
    onPrevious,
    onNext,
    onExit,
  }: Props = $props();
  const labels = editorMessages.versionHistory.compare;

  const marks = ["added", "changed", "removed"] as const;
  const changeCount = $derived(counts ? counts.added + counts.changed + counts.removed : 0);
</script>

<header
  data-editor-region="compare-bar"
  aria-label={labels.bar}
  class="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b bg-card px-3 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
>
  <div class="flex max-w-full min-w-0 items-center gap-2">
    <GitCompareIcon aria-hidden="true" class="size-4 shrink-0 text-muted-foreground" />
    <h1 class="min-w-0 text-sm font-medium wrap-anywhere" data-testid="compare-title">
      {labels.title(baseName, otherName)}
    </h1>
  </div>

  {#if counts}
    <p class="flex flex-wrap items-center text-sm" data-testid="compare-counts">
      {#if changeCount === 0}
        {labels.noDifference}
      {:else}
        {#each marks as mark, markIndex (mark)}{markIndex > 0 ? ", " : ""}<span
            class="inline-flex items-center gap-1.5 {markIndex > 0 ? 'ml-1.5' : ''}"
            ><span
              aria-hidden="true"
              data-legend-sign={changeSigns[mark]}
              class="inline-flex size-4 items-center justify-center rounded-[3px] border font-mono text-xs leading-none font-bold before:content-[attr(data-legend-sign)]"
              style="color: {changeColor(mark)}; border-color: {changeColor(
                mark,
              )}; background: color-mix(in oklab, {changeColor(mark)} 12%, var(--card));"
            ></span>{labels.counts[mark](counts[mark])}</span
          >{/each}
      {/if}
    </p>
  {/if}

  <!-- Always there, so a screen reader hears each step. -->
  <p
    role="status"
    class="min-w-0 grow basis-64 text-sm wrap-anywhere text-muted-foreground"
    data-testid="compare-change"
  >
    {#if isComparing}
      {labels.loading}
    {:else if currentChange}
      <span class="tabular-nums">{labels.position(currentChange.index + 1, changeCount)}</span>:
      <span class="text-foreground">{currentChange.text}</span>
    {/if}
  </p>

  <div class="flex flex-wrap items-center gap-1.5">
    <Button
      variant="outline"
      size="sm"
      aria-label={labels.previous}
      disabled={changeCount === 0}
      onclick={onPrevious}
    >
      <ChevronLeftIcon aria-hidden="true" class="size-3.5" />{labels.previousShort}
    </Button>
    <Button
      variant="outline"
      size="sm"
      aria-label={labels.next}
      disabled={changeCount === 0}
      onclick={onNext}
    >
      {labels.nextShort}<ChevronRightIcon aria-hidden="true" class="size-3.5" />
    </Button>
    <Button size="sm" onclick={onExit}>{labels.exit}</Button>
  </div>
</header>
