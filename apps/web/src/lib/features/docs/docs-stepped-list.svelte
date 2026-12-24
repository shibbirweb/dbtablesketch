<script lang="ts" module>
  /** The rows of a page that are drawn with it, and the most a step draws. */
  const rowsPerStep = 50;

  /**
   * How high the steps of a list were when its page was left, so that Back finds the page as high as
   * it was and returns to its place (DC-03.3).
   */
  const heightsWhenLeft = new WeakMap<readonly unknown[], readonly number[]>();
</script>

<script lang="ts" generics="Row extends { id: string }">
  // A list whose first rows are drawn with the page and the others in steps (draw-in-steps.ts).
  import { untrack, type Snippet } from "svelte";
  import { SvelteSet } from "svelte/reactivity";

  import { beforeNavigate } from "$app/navigation";

  import { drawInStep } from "./draw-in-steps.ts";

  type Props = {
    rows: readonly Row[];
    /** The rows of the lists above this one on the page. */
    rowsBefore?: number;
    /** A row's height in pixels until it is drawn, as near as can be told. */
    estimateHeight: (row: Row) => number;
    class?: string;
    /** A row, as an `li`. */
    row: Snippet<[Row]>;
  };

  let { rows, rowsBefore = 0, estimateHeight, class: className, row }: Props = $props();

  type Step = { rows: readonly Row[]; isDrawnAtOnce: boolean };

  const steps = $derived(
    Array.from({ length: Math.ceil(rows.length / rowsPerStep) }, (_, position): Step => {
      const start = position * rowsPerStep;
      return {
        rows: rows.slice(start, start + rowsPerStep),
        isDrawnAtOnce: rowsBefore + start < rowsPerStep,
      };
    }),
  );
  const drawnSteps = new SvelteSet<number>();
  const isDrawn = (step: Step, position: number) => step.isDrawnAtOnce || drawnSteps.has(position);

  function heightOf(step: Step, position: number): number {
    return (
      heightsWhenLeft.get(rows)?.[position] ??
      step.rows.reduce((height, stepRow) => height + estimateHeight(stepRow), 0)
    );
  }

  let list = $state<HTMLUListElement | null>(null);

  beforeNavigate(() => {
    if (list === null || list.offsetHeight === 0) {
      return;
    }
    const { children } = list;
    let childPosition = 0;
    const tops = steps.map((step, position) => {
      const { top } = children[childPosition]!.getBoundingClientRect();
      childPosition += isDrawn(step, position) ? step.rows.length : 1;
      return top;
    });
    const { bottom } = list.getBoundingClientRect();
    heightsWhenLeft.set(
      rows,
      tops.map((top, position) => (tops[position + 1] ?? bottom) - top),
    );
  });
</script>

<ul bind:this={list} class={className}>
  {#each steps as step, position (position)}
    {#if isDrawn(step, position)}
      {#each step.rows as stepRow (stepRow.id)}
        {@render row(stepRow)}
      {/each}
    {:else}
      <li
        aria-hidden="true"
        style:height="{untrack(() => heightOf(step, position))}px"
        data-docs-undrawn
        {@attach (placeholder) => drawInStep(placeholder, () => drawnSteps.add(position))}
      ></li>
    {/if}
  {/each}
</ul>
