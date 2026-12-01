// Hand-shaped relationship lines in the design preview: reading a drawn line into a route,
// moving its segments and corners, and Tidy line.
import { describe, expect, test } from "vitest";

import type { ManualRoute, SampleTable } from "#lib/features/design-preview/sample-schema.ts";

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
} from "./manual-route.ts";

function tableAt(id: string, x: number, y: number): SampleTable {
  return { id, name: id, color: "blue", x, y, width: 200, columns: [], indexes: [] };
}

const users = tableAt("users", 0, 0);
const orders = tableAt("orders", 400, 100);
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

  test("a vertical segment slides sideways and an end segment adds a step past its table", () => {
    expect(
      routeWithSegmentMoved(zRoute, { kind: "vertical", index: 0 }, { x: 260, y: 0 }, ends),
    ).toEqual({ ...zRoute, verticalXs: [260] });
    const stepped = routeWithSegmentMoved(zRoute, { kind: "fromEnd" }, { x: 0, y: 250 }, ends);
    expect(stepped.verticalXs).toEqual([220, 300]);
    expect(stepped.horizontalYs).toEqual([250]);
    expect(cornerCount(stepped, ends)).toBe(4);
  });

  test("a corner moves its vertical and its horizontal segment together", () => {
    const withStep = routeWithSegmentMoved(zRoute, { kind: "fromEnd" }, { x: 0, y: 250 }, ends);
    const [, , cornerOnInnerRun] = routeHandles(withStep, ends).corners;
    if (!cornerOnInnerRun) {
      throw new Error("The stepped route has no third corner");
    }
    const moved = routeWithCornerMoved(withStep, cornerOnInnerRun, { x: 320, y: 280 }, ends);
    expect(moved.verticalXs).toEqual([220, 320]);
    expect(moved.horizontalYs).toEqual([280]);
  });

  test("a jog of zero length is merged away when the drag ends", () => {
    const flatStep: ManualRoute = { ...zRoute, verticalXs: [220, 300], horizontalYs: [50] };
    expect(normalizedRoute(flatStep, ends)).toEqual(zRoute);
  });

  test("Tidy line keeps the fewest corners that still go around tables", () => {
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
