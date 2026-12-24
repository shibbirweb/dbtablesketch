<script lang="ts">
  // A relationship line (11-ui-architecture.md, Nodes and edges; RL-04, RL-09, RL-10). The route
  // is ours (relationship-route.ts): right angles with rounded corners from where the two tables
  // are now (their nodes' positions and our row geometry, as the design preview computes it, not
  // the handles Svelte Flow measures), so it follows a table live while it is dragged, through
  // the bend point when the line was dragged. The ends show the diagram's notation at every
  // level, as the design preview draws them: labels or crow's foot markers; below 25% they are
  // left out from 500 lines built (PF-01.5). A highlighted line (its table is selected, CV-09) is
  // drawn stronger; a selected one is dashed, the dashes running from the foreign key to the referenced column
  // (still with reduced motion), with a grip at its bend point and a handle on each segment and
  // corner (RL-12.1), as the design preview draws it; a line shaped by hand (RL-12) is drawn
  // through its stored runs and has no grip.
  // A line to a table that focus mode dims is dimmed too (CV-21). A labelled line (RL-10.3) shows
  // its label by its middle, above the tables, as in the design preview.
  // Pointer: hovering highlights the line and its two columns and shows a tooltip naming its ends
  // (RL-04.3), not during a drag; click selects, dragging the line or the grip moves the bend
  // point (one undo step, snapped to the grid), double-click resets it, right-click opens the
  // context menu (RL-05). Dragging a handle shapes the line by hand (RL-12.2), one undo step per
  // drag; pressing a hand-shaped line only selects it.
  import { useSvelteFlow, ViewportPortal, type EdgeProps } from "@xyflow/svelte";
  import { onDestroy } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import type { RelationshipEdge } from "../flow-elements.ts";
  import { relationshipEnds } from "#lib/features/canvas-ui/relationship-ends.ts";
  import LineLabel from "#lib/features/canvas-ui/line-label.svelte";
  import RelationshipLine from "#lib/features/canvas-ui/relationship-line.svelte";
  import type { ScreenPointer } from "#lib/features/canvas-ui/edge-scroll.ts";
  import {
    cornerCount,
    manualRouteFromPoints,
    normalizedRoute,
    routeWithCornerMoved,
    routeWithSegmentMoved,
    visibleRouteHandles,
    type CornerHandle,
    type ManualRoute,
    type RouteSegment,
  } from "#lib/features/canvas-ui/manual-route.ts";
  import type { Point } from "#lib/features/canvas-ui/route-geometry.ts";
  import RouteHandles from "#lib/features/canvas-ui/route-handles.svelte";
  import {
    manualRelationshipRoute,
    manualRouteOf,
    relationshipRoute,
    storedRouteOf,
    tidiedRelationshipRoute,
    type BendOffset,
    type Box,
  } from "../relationship-route.ts";

  let {
    id,
    source,
    target,
    data,
    sourceX,
    sourceY,
    targetX,
    targetY,
  }: EdgeProps<RelationshipEdge> = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const flow = useSvelteFlow();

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
  function boxOf(
    node: ReturnType<typeof flow.getInternalNode>,
    width: number,
    height: number,
  ): Box | null {
    if (!node) {
      return null;
    }
    const { x, y } = node.internals.positionAbsolute;
    const liveWidth = node.width ?? width;
    return { left: x, right: x + liveWidth, top: y, bottom: y + height };
  }

  /**
   * The line shaped by hand (RL-12), or null while it follows its automatic route. While one of
   * its handles is dragged, the route lives in the canvas state until the core has it.
   */
  const manualRoute = $derived.by((): ManualRoute | null => {
    if (canvas.liveRoute?.relationshipId === id) {
      return canvas.liveRoute.route;
    }
    return data?.relationship.route ? manualRouteOf(data.relationship.route) : null;
  });

  // The two tables' nodes are read as Svelte Flow holds them when the line's end points move:
  // it gives the line new ones whenever a table at either end moves. So a change elsewhere in
  // the diagram (a selection, a pan's new tables) does not route every line again (PF-01.5).
  const tableEnds = $derived.by(() => {
    if (!data) {
      return null;
    }
    void [sourceX, sourceY, targetX, targetY];
    const fromBox = boxOf(flow.getInternalNode(source), data.fromWidth, data.fromHeight);
    const toBox = boxOf(flow.getInternalNode(target), data.toWidth, data.toHeight);
    if (!fromBox || !toBox) {
      return null;
    }
    return {
      from: { box: fromBox, rowY: fromBox.top + data.fromRowMiddle },
      to: { box: toBox, rowY: toBox.top + data.toRowMiddle },
    };
  });
  const route = $derived.by(() => {
    if (!data || !tableEnds) {
      return null;
    }
    const relationship = data.relationship;
    const { from, to } = tableEnds;
    const isSelfReference = relationship.from.table_id === relationship.to.table_id;
    if (manualRoute) {
      return manualRelationshipRoute(from, to, isSelfReference, manualRoute);
    }
    return relationshipRoute(from, to, isSelfReference, bend, data.obstacles);
  });

  /**
   * A selected line's handles (RL-12.1), as the design preview shows them: an automatic line
   * reads as a route too, so its handles start from what is drawn, and its grip stays.
   */
  const handleRoute = $derived(
    route
      ? (manualRoute ?? manualRouteFromPoints(route.points, route.fromEnd.side, route.toEnd.side))
      : null,
  );
  const handles = $derived.by(() => {
    if (!data?.isSelected || !route || !handleRoute) {
      return null;
    }
    const ends = { fromEnd: route.fromEnd, toEnd: route.toEnd };
    return visibleRouteHandles(handleRoute, ends, canvas.zoom, manualRoute ? null : route.middle);
  });

  // A hovered line is drawn highlighted, as a selected one, and so are its columns (RL-04.3).
  const isHighlighted = $derived(Boolean(data?.isHighlighted) || canvas.isLineHovered(id));
  const isDimmed = $derived(
    data
      ? canvas.isDimmed(data.relationship.from.table_id) ||
          canvas.isDimmed(data.relationship.to.table_id)
      : false,
  );
  /** What compare mode says of the line (VH-05.2). */
  const change = $derived(canvas.changeOf("relationship", id));
  /** A colored line's CSS color (RL-13.2): its theme token, or the stored hex from elsewhere. */
  const lineColor = $derived(
    change || (data?.relationship.color && !canvas.changeMarks)
      ? canvas.colorOf("relationship", id, data?.relationship.color ?? null)
      : undefined,
  );
  const ends = $derived(
    data
      ? relationshipEnds(
          data.relationship.relationship_kind,
          data.relationship.from_optional,
          data.relationship.to_optional,
        )
      : null,
  );

  // The selected line tells the canvas where it is, so the popup can keep off it (RL-03.2), and
  // how to tidy it when it was shaped by hand (RL-12.5), as the design preview does.
  $effect(() => {
    if (data?.isSelected && route && tableEnds) {
      const shapedRoute = manualRoute;
      const { from, to } = tableEnds;
      const tableBoxes = data.obstacles;
      canvas.selectedRoute = {
        relationshipId: id,
        middle: route.middle,
        points: route.points,
        cornerCount: shapedRoute
          ? cornerCount(shapedRoute, { fromEnd: route.fromEnd, toEnd: route.toEnd })
          : 0,
        tidiedRoute: shapedRoute
          ? () => tidiedRelationshipRoute(from, to, shapedRoute, tableBoxes)
          : null,
      };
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
    if (data?.relationship.route) {
      // A hand-shaped line moves by its handles; pressing the line only selects it, as in the
      // design preview.
      canvas.callbacks.selectRelationship(id);
      return;
    }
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
        canvas.callbacks.scrollAtEdgeDuring(moveEvent, bendTo);
      }
      bendTo(moveEvent);
    };
    /** The bend follows the pointer in diagram units, so also while the view scrolls. */
    const bendTo = (screenPointer: ScreenPointer) => {
      const pointer = flow.screenToFlowPosition({
        x: screenPointer.clientX,
        y: screenPointer.clientY,
      });
      canvas.liveBend = {
        relationshipId,
        bend: {
          dx: layout.snap(startBend.dx + pointer.x - startFlow.x),
          dy: layout.snap(startBend.dy + pointer.y - startFlow.y),
        },
      };
    };
    const stop = () => {
      canvas.callbacks.stopScrollAtEdge();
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

  /**
   * Starts a drag on one of the selected line's handles (RL-12.2, RL-12.3), as the design
   * preview's reroute: a segment slides sideways, a corner moves both of its segments, each run
   * snapped to the grid; the segment on a column row adds a step just past the table instead.
   * Runs that line up merge when the drag ends, and the route goes to the core as one undo step.
   */
  function startReroute(
    event: PointerEvent,
    handle: { segment: RouteSegment } | { corner: CornerHandle },
    handleStart: Point,
  ) {
    event.stopPropagation();
    if (event.button !== 0 || !handleRoute) {
      return;
    }
    const relationshipId = id;
    const startRoute = handleRoute;
    const startFlow = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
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
        canvas.callbacks.scrollAtEdgeDuring(moveEvent, rerouteTo);
      }
      rerouteTo(moveEvent);
    };
    /** The handle follows the pointer in diagram units, so also while the view scrolls. */
    const rerouteTo = (screenPointer: ScreenPointer) => {
      if (!route) {
        return;
      }
      const pointer = flow.screenToFlowPosition({
        x: screenPointer.clientX,
        y: screenPointer.clientY,
      });
      const target = {
        x: layout.snap(handleStart.x + pointer.x - startFlow.x),
        y: layout.snap(handleStart.y + pointer.y - startFlow.y),
      };
      const ends = { fromEnd: route.fromEnd, toEnd: route.toEnd };
      canvas.liveRoute = {
        relationshipId,
        route:
          "segment" in handle
            ? routeWithSegmentMoved(startRoute, handle.segment, target, ends)
            : routeWithCornerMoved(startRoute, handle.corner, target, ends),
      };
    };
    const stop = () => {
      canvas.callbacks.stopScrollAtEdge();
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", cancel, true);
    };
    const finish = async (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) {
        return;
      }
      stop();
      const liveRoute = canvas.liveRoute;
      if (!hasMoved || liveRoute?.relationshipId !== relationshipId || !route) {
        return;
      }
      const ends = { fromEnd: route.fromEnd, toEnd: route.toEnd };
      const finishedRoute = { relationshipId, route: normalizedRoute(liveRoute.route, ends) };
      canvas.liveRoute = finishedRoute;
      await canvas.callbacks.shapeRelationshipLine(
        relationshipId,
        storedRouteOf(finishedRoute.route),
      );
      if (canvas.liveRoute === finishedRoute) {
        canvas.liveRoute = null;
      }
    };
    const cancel = () => {
      stop();
      if (canvas.liveRoute?.relationshipId === relationshipId) {
        canvas.liveRoute = null;
      }
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", finish, true);
    window.addEventListener("pointercancel", cancel, true);
  }

  /**
   * The pointer moved over the line: it becomes the hovered line, unless a button is held (a
   * drag, a pan or a new line passing over it), as the design preview does.
   */
  function hover(event: PointerEvent) {
    if (event.buttons !== 0 || canvas.isConnecting || canvas.liveBend || canvas.liveRoute) {
      if (canvas.hoveredRelationshipId !== null) {
        canvas.setHoveredLine(null);
      }
      return;
    }
    canvas.setHoveredLine({ relationshipId: id, clientX: event.clientX, clientY: event.clientY });
  }

  function leave() {
    if (canvas.hoveredRelationshipId === id) {
      canvas.setHoveredLine(null);
    }
  }

  // A line drawn again without the pointer leaving it (a rebuild, the compact level) lets go.
  onDestroy(leave);

  // Double-clicking a bent or hand-shaped line puts it back on its automatic route (RL-09.2,
  // RL-12.6), as in the design preview.
  function resetBend(event: MouseEvent) {
    event.stopPropagation();
    if ((data?.relationship.bend || data?.relationship.route) && canvas.isEditable) {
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
  <RelationshipLine
    path={route.path}
    fromEnd={route.fromEnd}
    toEnd={route.toEnd}
    {ends}
    notation={data.style}
    showsEnds={data.showsEnds}
    isSelected={data.isSelected}
    {isHighlighted}
    {isDimmed}
    isFlowReversed={data.relationship.flow_reversed}
    {change}
    color={lineColor}
    class="relationship-edge {isHighlighted ? 'is-highlighted' : ''} {data.isSelected
      ? 'is-selected'
      : ''}"
    attributes={{ "data-relationship-edge": id }}
  >
    {#snippet hitArea()}
      <!-- The wide, invisible path takes the pointer; the canvas has its own keyboard route to
           relationships (a column's Link to and the Tables list). Below 25% zoom (the compact
           level) lines are not picked, so it is left out there: one path less per line where
           the most lines are drawn (PF-01.4). -->
      {#if data.isPickable}
        <path
          d={route.path}
          class="relationship-hit-area nopan"
          fill="none"
          role="presentation"
          data-relationship-hit-area={id}
          onpointerdown={(event) => {
            if (event.button === 0) {
              leave();
            }
            startGesture(event, false);
          }}
          onpointermove={hover}
          onpointerleave={leave}
          ondblclick={resetBend}
          oncontextmenu={openMenu}
        />
      {/if}
    {/snippet}
    {#if handles}
      <!-- Handles on every segment and corner of the selected line (RL-12.1), above the tables
           as in the design preview; pointer only. -->
      <ViewportPortal target="front" class="pointer-events-none absolute top-0 left-0 z-20">
        <RouteHandles
          segments={handles.segments}
          corners={handles.corners}
          zoom={canvas.zoom}
          onSegmentPointerDown={startReroute}
          onCornerPointerDown={startReroute}
        />
      </ViewportPortal>
    {/if}
    {#if data.isSelected && !manualRoute}
      <!-- The grip moves the bend point (RL-09.2); pointer only, like the line itself. It is
           drawn above the tables, as in the design preview, which leaves it off a line shaped
           by hand. -->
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
  </RelationshipLine>
  <!-- A marked line shows its sign there, with or without a label. -->
  {#if data.label !== null || (change && data.showsEnds)}
    <ViewportPortal target="front">
      <LineLabel
        relationshipId={id}
        text={data.label ?? ""}
        x={route.middle.x}
        y={route.middle.y}
        {isDimmed}
        {change}
        color={lineColor}
      />
    </ViewportPortal>
  {/if}
{/if}
