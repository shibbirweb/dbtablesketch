// The F6 region order (TH-04.5) on a small page of regions: each region knows the controls inside
// it, as `Node.contains` does.
import { describe, expect, test } from "vitest";

import { regionAfter } from "./region-cycle.ts";

type FakeNode = { name: string };

function region(name: string, controls: FakeNode[] = []) {
  const regionNode = { name };
  return {
    name,
    node: regionNode,
    contains: (node: Node | null) =>
      node === (regionNode as unknown as Node) ||
      controls.some((control) => (control as unknown as Node) === node),
  };
}

const saveButton = { name: "Save" };
const tableSearch = { name: "Search tables" };
const zoomMenu = { name: "Zoom" };
const regions = [
  region("top bar", [saveButton]),
  region("left panel", [tableSearch]),
  region("canvas"),
  region("Issues panel"),
  region("status bar", [zoomMenu]),
];

function nameAfter(focused: FakeNode | null, direction: 1 | -1): string | undefined {
  return regionAfter(regions, focused as unknown as Node | null, direction)?.name;
}

describe("regionAfter", () => {
  test("TH-04.5 F6 moves from a control to the next region, Shift+F6 to the previous one", () => {
    expect(nameAfter(saveButton, 1)).toBe("left panel");
    expect(nameAfter(tableSearch, 1)).toBe("canvas");
    expect(nameAfter(tableSearch, -1)).toBe("top bar");
  });

  test("TH-04.5 from a focused region F6 goes on to the next one", () => {
    expect(nameAfter(regions[2]!.node, 1)).toBe("Issues panel");
    expect(nameAfter(regions[3]!.node, -1)).toBe("canvas");
  });

  test("TH-04.5 the cycle wraps around at both ends", () => {
    expect(nameAfter(zoomMenu, 1)).toBe("top bar");
    expect(nameAfter(saveButton, -1)).toBe("status bar");
  });

  test("TH-04.5 from outside every region F6 starts at the first, Shift+F6 at the last", () => {
    expect(nameAfter(null, 1)).toBe("top bar");
    expect(nameAfter({ name: "body" }, -1)).toBe("status bar");
  });

  test("no regions, no move", () => {
    expect(regionAfter([], null, 1)).toBeUndefined();
  });
});
