<script lang="ts">
  // SPIKE-01 (#305): our own lasso (11-ui-architecture.md, Interaction rules; SE-01). Shift-drag
  // on empty canvas draws it. While dragging it hit-tests the light index, so it sees every
  // object, rendered or not, and highlights the rendered ones through a reactive set (no node
  // array rebuild per move). Release hands the ids to the selection.
  import type { IndexEntry } from "@dbtablesketch/core-protocol";
  import { useSvelteFlow } from "@xyflow/svelte";
  import type { SvelteSet } from "svelte/reactivity";

  type Props = {
    container: HTMLDivElement | null;
    lightIndex: IndexEntry[];
    highlightedIds: SvelteSet<string>;
    onselect: (ids: Set<string>) => void;
  };

  let { container, lightIndex, highlightedIds, onselect }: Props = $props();

  const flow = useSvelteFlow();
  let start = $state<{ x: number; y: number } | null>(null);
  let current = $state<{ x: number; y: number } | null>(null);
  let pendingFrame = 0;
  const hitTestMilliseconds: number[] = [];

  const screenBox = $derived.by(() => {
    if (!start || !current || !container) {
      return null;
    }
    const bounds = container.getBoundingClientRect();
    return {
      left: Math.min(start.x, current.x) - bounds.left,
      top: Math.min(start.y, current.y) - bounds.top,
      width: Math.abs(current.x - start.x),
      height: Math.abs(current.y - start.y),
    };
  });

  function hitTest(): Set<string> {
    const started = performance.now();
    const first = flow.screenToFlowPosition(start!);
    const second = flow.screenToFlowPosition(current!);
    const left = Math.min(first.x, second.x);
    const right = Math.max(first.x, second.x);
    const top = Math.min(first.y, second.y);
    const bottom = Math.max(first.y, second.y);
    const hits = new Set<string>();
    for (const entry of lightIndex) {
      if (entry.kind === "table" && entry.x <= right && entry.x + entry.w >= left && entry.y <= bottom && entry.y + entry.h >= top) {
        hits.add(entry.id);
      }
    }
    hitTestMilliseconds.push(performance.now() - started);
    return hits;
  }

  function updateHighlight(): void {
    pendingFrame = 0;
    const hits = hitTest();
    for (const id of highlightedIds) {
      if (!hits.has(id)) {
        highlightedIds.delete(id);
      }
    }
    for (const id of hits) {
      if (!highlightedIds.has(id)) {
        highlightedIds.add(id);
      }
    }
  }

  function onPointerMove(event: PointerEvent): void {
    current = { x: event.clientX, y: event.clientY };
    if (!pendingFrame) {
      pendingFrame = requestAnimationFrame(updateHighlight);
    }
  }

  function onPointerUp(): void {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    if (pendingFrame) {
      cancelAnimationFrame(pendingFrame);
      pendingFrame = 0;
    }
    const hits = hitTest();
    highlightedIds.clear();
    start = null;
    current = null;
    onselect(hits);
  }

  function onPointerDownCapture(event: PointerEvent): void {
    const target = event.target as Element | null;
    if (!event.shiftKey || event.button !== 0 || !target?.classList.contains("svelte-flow__pane")) {
      return;
    }
    // Keep Svelte Flow from panning: no compatibility mouse events, no pane handlers.
    event.preventDefault();
    event.stopPropagation();
    start = { x: event.clientX, y: event.clientY };
    current = start;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  }

  $effect(() => {
    if (!container) {
      return;
    }
    const element = container;
    const stopMouseDown = (event: MouseEvent) => {
      if (event.shiftKey && (event.target as Element | null)?.classList.contains("svelte-flow__pane")) {
        event.stopPropagation();
      }
    };
    element.addEventListener("pointerdown", onPointerDownCapture, { capture: true });
    element.addEventListener("mousedown", stopMouseDown, { capture: true });
    (window as unknown as { spikeLasso: unknown }).spikeLasso = { hitTestMilliseconds };
    return () => {
      element.removeEventListener("pointerdown", onPointerDownCapture, { capture: true });
      element.removeEventListener("mousedown", stopMouseDown, { capture: true });
    };
  });
</script>

{#if screenBox}
  <div
    class="pointer-events-none absolute z-10 border border-blueprint bg-blueprint/10"
    style="left: {screenBox.left}px; top: {screenBox.top}px; width: {screenBox.width}px; height: {screenBox.height}px;"
  ></div>
{/if}
