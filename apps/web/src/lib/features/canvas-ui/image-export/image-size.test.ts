// An image's size before drawing (EX-07.3), from index entries.
import { describe, expect, test } from "vitest";

import { imageMargin } from "./diagram-svg.ts";
import { boundsOfEntries, imageSizeOf, type SizedEntry } from "./image-size.ts";

function tableEntry(x: number, y: number, columnCount: number, isCollapsed = false): SizedEntry {
  // `h` as the core gives it with Show comments on, which the image does not draw.
  return { kind: "table", x, y, w: 200, h: 999, collapsed: isCollapsed, column_count: columnCount };
}

describe("image size", () => {
  test("imageSizeOf gives null for an empty scope", () => {
    expect(boundsOfEntries([])).toBeNull();
    expect(imageSizeOf(null, 1.25)).toBeNull();
  });

  test("tables are measured as the image draws them, groups and notes by their box", () => {
    const bounds = boundsOfEntries([
      tableEntry(0, 0, 3),
      tableEntry(300, 0, 0),
      tableEntry(0, 200, 5, true),
      { kind: "note", x: 600, y: -50, w: 100, h: 80, collapsed: false, column_count: 0 },
    ]);
    // Three rows of 26 under a 34 header; a collapsed table is its header alone.
    expect(bounds).toEqual({ x: 0, y: -50, w: 700, h: 284 });
  });

  test("the size adds the margin, scales and rounds up, and refuses over the limits", () => {
    const bounds = { x: 0, y: 0, w: 1000, h: 500 };
    expect(imageSizeOf(bounds, 1.25)).toEqual({
      width: Math.ceil((1000 + imageMargin * 2) * 1.25),
      height: Math.ceil((500 + imageMargin * 2) * 1.25),
      isTooLarge: false,
    });
    // Over 16,384 px on an edge.
    expect(imageSizeOf({ x: 0, y: 0, w: 9000, h: 100 }, 2)?.isTooLarge).toBe(true);
    // Under the edge limit, over 25 megapixels.
    expect(imageSizeOf({ x: 0, y: 0, w: 6000, h: 6000 }, 1)?.isTooLarge).toBe(true);
    expect(imageSizeOf({ x: 0, y: 0, w: 4000, h: 4000 }, 1)?.isTooLarge).toBe(false);
  });
});
