<script lang="ts">
  // A relationship line (11-ui-architecture.md, Nodes and edges; RL-04, RL-09, RL-10). The route
  // is ours (relationship-route.ts): right angles with rounded corners from where the two tables
  // are now (their nodes' positions and our row geometry, as the design preview computes it, not
  // the handles Svelte Flow measures), so it follows a table live while it is dragged, through
  // the bend point when the line was dragged. The ends show the diagram's notation above the compact level: labels or
  // crow's foot markers. A highlighted line (its table is selected, CV-09) is drawn stronger; a
  // selected one is dashed, the dashes running from the foreign key to the referenced column
  // (still with reduced motion), with a grip at its bend point, as the design preview draws it.
  // Pointer: click selects, dragging the line or the grip moves the bend point (one undo step,
  // snapped to the grid), double-click resets it, right-click opens the context menu (RL-05).
  import { useInternalNode, useSvelteFlow, ViewportPortal, type EdgeProps } from "@xyflow/svelte";
  import { onDestroy } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import type { RelationshipEdge } from "../flow-elements.ts";
  import {
    crowsFootPath,
    endLabel,
    labelPosition,
    oneMarkPath,
    optionalMarkCenter,
    relationshipEnds,
  } from "../relationship-notation.ts";
  import { relationshipRoute, type BendOffset, type Box } from "../relationship-route.ts";

  let { id, source, target, data }: EdgeProps<RelationshipEdge> = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const flow = useSvelteFlow();
  const sourceNode = useInternalNode(() => ({ id: source }));
  const targetNode = useInternalNode(() => ({ id: target }));

  // While the line is dragged, its bend lives in the canvas state, so the gesture survives Svelte
  // Flow drawing the edge again when it becomes selected.
  const bend = $derived(
    canvas.liveBend?.relationshipId === id
      ? canvas.liveBend.bend
      : (data?.relationship.bend ?? null),
  );

  /**
   * A table's box from where its node is now (live while it is dragged or resized) and the
   * width and height the line was built with.
   */
  function boxOf(node: typeof sourceNode.current, width: number, height: number): Box | null {
    if (!node) {
      return null;
    }
    const { x, y } = node.internals.positionAbsolute;
    const liveWidth = node.width ?? width;
    return { left: x, right: x + liveWidth, top: y, bottom: y + height };
  }

  const route = $derived.by(() => {
    if (!data) {
      return null;
    }
    const fromBox = boxOf(sourceNode.current, data.fromWidth, data.fromHeight);
    const toBox = boxOf(targetNode.current, data.toWidth, data.toHeight);
    if (!fromBox || !toBox) {
      return null;
    }
    const relationship = data.relationship;
    return relationshipRoute(
      { box: fromBox, rowY: fromBox.top + data.fromRowMiddle },
      { box: toBox, rowY: toBox.top + data.toRowMiddle },
      relationship.from.table_id === relationship.to.table_id,
      bend,
      data.obstacles,
    );
  });
  const ends = $derived(
    data
      ? relationshipEnds(
          data.relationship.relationship_kind,
          data.relationship.from_optional,
          data.relationship.to_optional,
        )
      : null,
  );

  // The selected line tells the canvas where it is, so the popup can keep off it (RL-03.2).
  $effect(() => {
    if (data?.isSelected && route) {
      canvas.selectedRoute = { relationshipId: id, middle: route.middle, points: route.points };
    }
  });

  onDestroy(() => {
    if (canvas.selectedRoute?.relationshipId === id) {
      canvas.selectedRoute = null;
    }
  });

  // --- Pointer: select, bend, reset, context menu ---

  const dragThreshold = 3;

  /**
   * Starts a click or a drag on the line or its grip. The pointer is followed on the window, so
   * the gesture goes on when the edge is drawn again (it becomes selected on the first move).
   */
  function startGesture(event: PointerEvent, isFromGrip: boolean) {
    if (event.button !== 0 || !route) {
      return;
    }
    event.stopPropagation();
    const relationshipId = id;
    const startFlow = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const current = bend ?? { dx: 0, dy: 0 };
    // From the line, the point starts where the line was grabbed, so it is pulled from there.
    const startBend: BendOffset = isFromGrip
      ? current
      : {
          dx: current.dx + startFlow.x - route.middle.x,
          dy: current.dy + startFlow.y - route.middle.y,
        };
    const startClient = { x: event.clientX, y: event.clientY };
    const pointerId = event.pointerId;
    let hasMoved = false;

    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) {
        return;
      }
      const distance = Math.hypot(
        moveEvent.clientX - startClient.x,
        moveEvent.clientY - startClient.y,
      );
      if (!hasMoved && (distance < dragThreshold || !canvas.isEditable)) {
        return;
      }
      if (!hasMoved) {
        hasMoved = true;
        canvas.callbacks.selectRelationship(relationshipId);
      }
      const pointer = flow.screenToFlowPosition({ x: moveEvent.clientX, y: moveEvent.clientY });
      canvas.liveBend = {
        relationshipId,
        bend: {
          dx: layout.snap(startBend.dx + pointer.x - startFlow.x),
          dy: layout.snap(startBend.dy + pointer.y - startFlow.y),
        },
      };
    };
    const stop = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", cancel, true);
    };
    const finish = async (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) {
        return;
      }
      stop();
      const liveBend = canvas.liveBend;
      if (!hasMoved || liveBend?.relationshipId !== relationshipId) {
        canvas.callbacks.selectRelationship(relationshipId);
        return;
      }
      await canvas.callbacks.bendRelationship(relationshipId, liveBend.bend);
      if (canvas.liveBend === liveBend) {
        canvas.liveBend = null;
      }
    };
    const cancel = () => {
      stop();
      if (canvas.liveBend?.relationshipId === relationshipId) {
        canvas.liveBend = null;
      }
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", cancel, true);
  }

  function resetBend(event: MouseEvent) {
    event.stopPropagation();
    if (data?.relationship.bend && canvas.isEditable) {
      void canvas.callbacks.bendRelationship(id, null);
    }
  }

  function openMenu(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    canvas.callbacks.selectRelationship(id);
    canvas.callbacks.openRelationshipMenu(id, event.clientX, event.clientY);
  }
</script>

{#if route && data && ends}
  <g
    class="relationship-edge {data.isHighlighted ? 'is-highlighted' : ''} {data.isSelected
      ? 'is-selected'
      : ''}"
    data-relationship-edge={id}
  >
    <!-- The wide, invisible path takes the pointer; the canvas has its own keyboard route to
         relationships (a column's Link to and the Tables list). Below 25% zoom (the compact
         level) lines are not picked, so it is left out there: one path less per line where
         the most lines are drawn (PF-01.4). -->
    {#if data.showsEnds}
      <path
        d={route.path}
        class="relationship-hit-area nopan"
        fill="none"
        role="presentation"
        data-relationship-hit-area={id}
        onpointerdown={(event) => startGesture(event, false)}
        ondblclick={resetBend}
        oncontextmenu={openMenu}
      />
    {/if}
    <path
      d={route.path}
      class="relationship-line {data.isSelected ? 'relationship-line-selected' : ''}"
      fill="none"
      data-relationship-direction={data.isSelected ? "" : undefined}
    />
    {#if data.showsEnds}
      {#if data.style === "labels"}
        {#each [{ end: route.fromEnd, multiplicity: ends.from, name: "from" }, { end: route.toEnd, multiplicity: ends.to, name: "to" }] as lineEnd (lineEnd.name)}
          {@const position = labelPosition(lineEnd.end)}
          <text
            x={position.x}
            y={position.y}
            text-anchor={position.anchor}
            class="relationship-label"
            data-relationship-end={lineEnd.name}
          >
            {endLabel(lineEnd.multiplicity)}
          </text>
        {/each}
      {:else}
        {#each [{ end: route.fromEnd, multiplicity: ends.from, name: "from" }, { end: route.toEnd, multiplicity: ends.to, name: "to" }] as lineEnd (lineEnd.name)}
          <path
            d={lineEnd.multiplicity.isMany ? crowsFootPath(lineEnd.end) : oneMarkPath(lineEnd.end)}
            class="relationship-marker"
            fill="none"
            data-relationship-end={lineEnd.name}
            data-marker={lineEnd.multiplicity.isMany ? "many" : "one"}
          />
          {#if lineEnd.multiplicity.isOptional}
            {@const center = optionalMarkCenter(lineEnd.end)}
            <circle
              cx={center.x}
              cy={center.y}
              r="3.5"
              class="relationship-optional-mark"
              data-optional-mark={lineEnd.name}
            />
          {/if}
        {/each}
      {/if}
    {/if}
    {#if data.isSelected}
      <!-- The grip moves the bend point (RL-09.2); pointer only, like the line itself. It is
           drawn above the tables, as in the design preview. -->
      <ViewportPortal
        target="front"
        class="relationship-grip nopan pointer-events-auto absolute z-20 flex size-4 -translate-x-1/2 -translate-y-1/2 cursor-move items-center justify-center rounded-full border-2 border-blueprint bg-card shadow-md ring-4 ring-blueprint/15 hover:scale-125"
        style="left: {route.middle.x}px; top: {route.middle.y}px;"
        title={messages.moveRelationshipLine}
        aria-hidden="true"
        data-relationship-grip={id}
        onpointerdown={(event: PointerEvent) => startGesture(event, true)}
        ondblclick={resetBend}
        oncontextmenu={openMenu}
      >
        <span class="size-1.5 rounded-full bg-blueprint"></span>
      </ViewportPortal>
    {/if}
  </g>
{/if}
