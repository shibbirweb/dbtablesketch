// Hand-shaped relationship lines (RL-12), shared by both canvases: reading a drawn line into a route,
// moving its segments and corners, and Tidy line.
import { describe, expect, test } from "vitest";

import {
  cornerCount,
  manualRouteFromPoints,
  manualRoutePoints,
  normalizedRoute,
  routeEnds,
  routeHandles,
  routeWithCornerMoved,
  routeWithSegmentMoved,
  tidiedRoute,
  type ManualRoute,
  visibleRouteHandles,
} from "./manual-route.ts";
import type { RouteTable } from "./route-geometry.ts";

function tableAt(x: number, y: number): RouteTable {
  return { x, y, width: 200 };
}

const users = tableAt(0, 0);
const orders = tableAt(400, 100);
const ends = routeEnds(users, 50, orders, 150, { fromSide: "right", toSide: "left" });
const zRoute: ManualRoute = {
  fromSide: "right",
  toSide: "left",
  verticalXs: [300],
  horizontalYs: [],
};

describe("manual relationship routes", () => {
  test("a drawn right-angle line reads back into the same route", () => {
    const points = manualRoutePoints(zRoute, ends);
    expect(points).toEqual([
      { x: 200, y: 50 },
      { x: 300, y: 50 },
      { x: 300, y: 150 },
      { x: 400, y: 150 },
    ]);
    expect(manualRouteFromPoints(points, "right", "left")).toEqual(zRoute);
  });

  test("every segment and corner gets a handle", () => {
    const handles = routeHandles(zRoute, ends);
    expect(handles.segments.map((handle) => handle.segment)).toEqual([
      { kind: "fromEnd" },
      { kind: "vertical", index: 0 },
      { kind: "toEnd" },
    ]);
    expect(handles.corners.map((corner) => corner.point)).toEqual([
      { x: 300, y: 50 },
      { x: 300, y: 150 },
    ]);
  });

  test("RL-12.1 a segment shorter than 36 px on screen has no handle, at any zoom", () => {
    // The segments are 100 (from end), 100 (vertical) and 100 (to end) long in canvas units.
    const atFull = visibleRouteHandles(zRoute, ends, 1, null);
    expect(atFull.segments).toHaveLength(3);
    expect(atFull.corners).toHaveLength(2);
    // At 30% they are 30 px on screen: no segment handles, the corners stay.
    const zoomedOut = visibleRouteHandles(zRoute, ends, 0.3, null);
    expect(zoomedOut.segments).toHaveLength(0);
    expect(zoomedOut.corners).toHaveLength(2);
    expect(visibleRouteHandles(zRoute, ends, 0.36, null).segments).toHaveLength(3);
  });

  test("RL-12.1 an automatic line's grip keeps its spot: a handle under it is left out", () => {
    // The grip on the vertical run's middle covers that segment's handle, not the corners 50 away.
    const handles = visibleRouteHandles(zRoute, ends, 1, { x: 300, y: 100 });
    expect(handles.segments.map((handle) => handle.segment.kind)).toEqual(["fromEnd", "toEnd"]);
    expect(handles.corners).toHaveLength(2);
  });

  test("RL-12.3 a vertical segment slides sideways and an end segment adds a step past its table", () => {
    expect(
      routeWithSegmentMoved(zRoute, { kind: "vertical", index: 0 }, { x: 260, y: 0 }, ends),
    ).toEqual({ ...zRoute, verticalXs: [260] });
    const stepped = routeWithSegmentMoved(zRoute, { kind: "fromEnd" }, { x: 0, y: 250 }, ends);
    expect(stepped.verticalXs).toEqual([220, 300]);
    expect(stepped.horizontalYs).toEqual([250]);
    expect(cornerCount(stepped, ends)).toBe(4);
  });

  test("RL-12.2 a corner moves its vertical and its horizontal segment together", () => {
    const withStep = routeWithSegmentMoved(zRoute, { kind: "fromEnd" }, { x: 0, y: 250 }, ends);
    const [, , cornerOnInnerRun] = routeHandles(withStep, ends).corners;
    if (!cornerOnInnerRun) {
      throw new Error("The stepped route has no third corner");
    }
    const moved = routeWithCornerMoved(withStep, cornerOnInnerRun, { x: 320, y: 280 }, ends);
    expect(moved.verticalXs).toEqual([220, 320]);
    expect(moved.horizontalYs).toEqual([280]);
  });

  test("RL-12.2 a jog of zero length is merged away when the drag ends", () => {
    const flatStep: ManualRoute = { ...zRoute, verticalXs: [220, 300], horizontalYs: [50] };
    expect(normalizedRoute(flatStep, ends)).toEqual(zRoute);
  });

  test("RL-12.5 Tidy line keeps the fewest corners that still go around tables", () => {
    const zigzag: ManualRoute = {
      fromSide: "right",
      toSide: "left",
      verticalXs: [240, 280, 320, 360],
      horizontalYs: [90, 70, 120],
    };
    expect(cornerCount(zigzag, ends)).toBe(8);
    const tidied = tidiedRoute(
      zigzag,
      users,
      50,
      orders,
      150,
      [
        { x: 0, y: 0, width: 200, height: 120 },
        { x: 400, y: 100, width: 200, height: 120 },
      ],
      { from: 120, to: 120 },
    );
    expect(cornerCount(tidied, ends)).toBe(2);
    expect(tidied.fromSide).toBe("right");
    expect(tidied.toSide).toBe("left");
  });
});
