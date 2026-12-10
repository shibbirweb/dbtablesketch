<script lang="ts">
  // The rectangles drawing (PF-01.6, D11, D3 of the low zoom plan): below the name-only cut-off
  // with many tables in view, the tables in view are drawn as plain colored rectangles on one
  // <canvas>, and the relationships as hairlines between table centres, from the light index.
  // The canvas covers the same box as the Svelte Flow viewport (absolute, inset 0, inside the
  // same container) and takes no pointer events, so a drag still pans the viewport beneath; a
  // click or double-click on the pane is read from a listener on the canvas's parent element and
  // hit-tested here. Drawing waits for the next animation frame after any change, one frame at a
  // time. Geometry lives in `table-rectangles.ts`.
  import type { Id, IndexEntry } from "@dbtablesketch/core-protocol";

  import { tableColorStyle } from "./table-colors.ts";
  import {
    type RectangleLine,
    type RectangleTable,
    type ScreenView,
    lineEnds,
    screenRectangle,
    tableAtPoint,
    tablesInView,
  } from "./table-rectangles.ts";

  type Props = {
    tables: readonly IndexEntry[];
    lines: readonly RectangleLine[];
    view: ScreenView;
    selectedTableIds: ReadonlySet<Id>;
    onSelectTable?(tableId: Id): void;
    onZoomToTable?(tableId: Id): void;
  };

  let { tables, lines, view, selectedTableIds, onSelectTable, onZoomToTable }: Props = $props();

  /** How much of a table's color the rectangle takes over the card color, as in the minimap. */
  const tableColorShare = 55;
  /** Lines in the muted line color at the opacity the canvas draws them with. */
  const lineOpacity = 0.7;
  const lineWidth = 1;
  const selectionWidth = 2;
  /** A pointer that moved further than this between press and release panned; no click. */
  const clickSlop = 4;

  type DrawInputs = {
    tables: readonly RectangleTable[];
    tablesById: ReadonlyMap<Id, RectangleTable>;
    lines: readonly RectangleLine[];
    view: ScreenView;
    selectedTableIds: ReadonlySet<Id>;
  };

  let canvasElement: HTMLCanvasElement | undefined = $state();
  let colorProbe: HTMLSpanElement | undefined = $state();
  /** Bumped when the theme changes, so the colors are resolved again and the layer redraws. */
  let themeVersion = $state(0);

  const rectangleTables = $derived(
    tables.map((entry): RectangleTable => ({
      id: entry.id,
      x: entry.x,
      y: entry.y,
      w: entry.w,
      h: entry.h,
      color: tableColorStyle(entry.color),
    })),
  );
  const tablesById = $derived(new Map(rectangleTables.map((table) => [table.id, table])));

  let latestInputs: DrawInputs | null = null;
  let pendingFrame = 0;
  /** The tables the last frame drew, in drawing order, for the hit test. */
  let drawnTables: readonly RectangleTable[] = [];
  let drawnView: ScreenView | null = null;
  /** Each CSS color value resolved to a color the 2D context reads, per theme; a plain cache. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const resolvedColors = new Map<string, string>();
  let colorReader: CanvasRenderingContext2D | null = null;

  $effect(() => {
    void themeVersion;
    latestInputs = {
      tables: rectangleTables,
      tablesById,
      lines,
      view: { x: view.x, y: view.y, zoom: view.zoom, width: view.width, height: view.height },
      selectedTableIds,
    };
    if (pendingFrame === 0) {
      pendingFrame = requestAnimationFrame(drawFrame);
    }
  });

  $effect(() => {
    return () => {
      cancelAnimationFrame(pendingFrame);
      pendingFrame = 0;
    };
  });

  // The theme is the `dark` class on <html>: resolve the colors again when it changes.
  $effect(() => {
    const observer = new MutationObserver(() => {
      resolvedColors.clear();
      themeVersion += 1;
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  });

  // Clicks and double-clicks on the pane, from the parent, since the canvas takes no pointer
  // events (so the pane beneath still pans).
  $effect(() => {
    const container = canvasElement?.parentElement;
    if (!container) {
      return;
    }
    let pressX = 0;
    let pressY = 0;
    const handlePointerDown = (event: PointerEvent) => {
      pressX = event.clientX;
      pressY = event.clientY;
    };
    const handleClick = (event: MouseEvent) => {
      if (Math.hypot(event.clientX - pressX, event.clientY - pressY) > clickSlop) {
        return;
      }
      const tableId = tableAtEvent(event);
      if (tableId !== null) {
        onSelectTable?.(tableId);
      }
    };
    const handleDoubleClick = (event: MouseEvent) => {
      const tableId = tableAtEvent(event);
      if (tableId !== null) {
        onZoomToTable?.(tableId);
      }
    };
    // Capture phase: the pane may stop the press from bubbling, and a click is told from a pan by it.
    container.addEventListener("pointerdown", handlePointerDown, true);
    container.addEventListener("click", handleClick);
    container.addEventListener("dblclick", handleDoubleClick);
    return () => {
      container.removeEventListener("pointerdown", handlePointerDown, true);
      container.removeEventListener("click", handleClick);
      container.removeEventListener("dblclick", handleDoubleClick);
    };
  });

  /** The table under a pointer event on the pane, or null (elsewhere, or off every table). */
  function tableAtEvent(event: MouseEvent): Id | null {
    const target = event.target as Element | null;
    if (!canvasElement || !drawnView || !target?.closest(".svelte-flow__pane")) {
      return null;
    }
    const box = canvasElement.getBoundingClientRect();
    return tableAtPoint(drawnTables, drawnView, event.clientX - box.left, event.clientY - box.top);
  }

  /** A CSS color (a theme token, a hex) as a color the 2D context reads, resolved once a theme. */
  function resolveColor(cssColor: string): string {
    const known = resolvedColors.get(cssColor);
    if (known !== undefined) {
      return known;
    }
    let resolved = "#808080";
    if (colorProbe) {
      colorProbe.style.color = cssColor;
      resolved = readableColor(getComputedStyle(colorProbe).color);
    }
    resolvedColors.set(cssColor, resolved);
    return resolved;
  }

  /** A computed color (it may be `oklab(...)`) as `rgba(...)`, read back from one pixel. */
  function readableColor(computedColor: string): string {
    if (!colorReader) {
      const readerCanvas = document.createElement("canvas");
      readerCanvas.width = 1;
      readerCanvas.height = 1;
      colorReader = readerCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (!colorReader) {
      return computedColor;
    }
    colorReader.clearRect(0, 0, 1, 1);
    colorReader.fillStyle = computedColor;
    colorReader.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = colorReader.getImageData(0, 0, 1, 1).data;
    return `rgba(${red}, ${green}, ${blue}, ${(alpha ?? 255) / 255})`;
  }

  function drawFrame(): void {
    pendingFrame = 0;
    const inputs = latestInputs;
    const context = canvasElement?.getContext("2d");
    if (!canvasElement || !context || !inputs) {
      return;
    }
    const pixelRatio = window.devicePixelRatio || 1;
    const width = canvasElement.clientWidth;
    const height = canvasElement.clientHeight;
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (canvasElement.width !== pixelWidth || canvasElement.height !== pixelHeight) {
      canvasElement.width = pixelWidth;
      canvasElement.height = pixelHeight;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    const drawView: ScreenView = { ...inputs.view, width, height };

    // Lines first, under the tables, as one path.
    context.beginPath();
    for (const line of inputs.lines) {
      const ends = lineEnds(line, inputs.tablesById, drawView);
      if (ends) {
        context.moveTo(ends.fromX, ends.fromY);
        context.lineTo(ends.toX, ends.toY);
      }
    }
    context.globalAlpha = lineOpacity;
    context.strokeStyle = resolveColor("var(--muted-foreground)");
    context.lineWidth = lineWidth;
    context.stroke();
    context.globalAlpha = 1;

    // Tables in index order, so a later table lies on top, as the hit test assumes. The fill
    // changes only when the color does.
    const visibleTables = tablesInView(inputs.tables, drawView);
    let currentColor = "";
    for (const table of visibleTables) {
      const fillColor = resolveColor(
        `color-mix(in oklab, ${table.color} ${tableColorShare}%, var(--card))`,
      );
      if (fillColor !== currentColor) {
        context.fillStyle = fillColor;
        currentColor = fillColor;
      }
      const rectangle = screenRectangle(table, drawView);
      context.fillRect(rectangle.x, rectangle.y, rectangle.width, rectangle.height);
    }

    // Selected tables get an outline in the selection color.
    if (inputs.selectedTableIds.size > 0) {
      context.strokeStyle = resolveColor("var(--blueprint)");
      context.lineWidth = selectionWidth;
      for (const table of visibleTables) {
        if (inputs.selectedTableIds.has(table.id)) {
          const rectangle = screenRectangle(table, drawView);
          context.strokeRect(rectangle.x, rectangle.y, rectangle.width, rectangle.height);
        }
      }
    }

    drawnTables = visibleTables;
    drawnView = drawView;
    canvasElement.dataset.drawnTables = String(visibleTables.length);
  }
</script>

<canvas
  bind:this={canvasElement}
  data-testid="table-rectangles"
  aria-hidden="true"
  class="pointer-events-none absolute inset-0 size-full"
></canvas>
<span bind:this={colorProbe} aria-hidden="true" class="hidden"></span>
