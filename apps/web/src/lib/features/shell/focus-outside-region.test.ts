// Leaving the canvas region by Tab (TH-04.5): the next focus stop after the region, or the
// previous one before it, skipping every stop inside.
import { describe, expect, test } from "vitest";

import { tabbableOutside, type RegionPosition } from "./focus-outside-region.ts";

const pageStops: [string, RegionPosition][] = [
  ["Save", "before"],
  ["Search tables", "before"],
  ["Add table", "inside"],
  ["users", "inside"],
  ["orders", "inside"],
  ["Hide issues", "after"],
  ["Zoom", "after"],
];
const stopNames = pageStops.map(([name]) => name);
const positionByName = new Map(pageStops);

function stopAfter(direction: 1 | -1, names: string[] = stopNames): string | undefined {
  return tabbableOutside(names, (name) => positionByName.get(name)!, direction);
}

describe("tabbableOutside", () => {
  test("TH-04.5 Tab from the canvas region goes to the first stop after it, past the tables", () => {
    expect(stopAfter(1)).toBe("Hide issues");
  });

  test("TH-04.5 Shift+Tab from the canvas region goes to the last stop before it", () => {
    expect(stopAfter(-1)).toBe("Search tables");
  });

  test("no stop on that side, no move (the browser's own Tab then runs)", () => {
    const insideAndBefore = stopNames.filter((name) => positionByName.get(name) !== "after");
    expect(stopAfter(1, insideAndBefore)).toBeUndefined();
  });
});
