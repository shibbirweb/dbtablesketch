// The design preview's table drawing by zoom with Optimized view on and off (CV-25.2, CV-25.3).
import { describe, expect, test } from "vitest";

import { shownColumnDisplay } from "./shown-column-display.ts";

describe("shown column display", () => {
  test("CV-25.2 with Optimized view off the zoom never hides rows", () => {
    for (const zoom of [2, 1, 0.5, 0.4, 0.25, 0.2, 0.1]) {
      expect(shownColumnDisplay("all", zoom, false)).toBe("all");
      expect(shownColumnDisplay("keys", zoom, false)).toBe("keys");
      expect(shownColumnDisplay("names", zoom, false)).toBe("names");
    }
  });

  test("CV-25.3 with Optimized view on the zoom's level of detail applies at 50% and 25%", () => {
    expect(shownColumnDisplay("all", 1, true)).toBe("all");
    expect(shownColumnDisplay("all", 0.5, true)).toBe("all");
    expect(shownColumnDisplay("all", 0.4, true)).toBe("keys");
    expect(shownColumnDisplay("all", 0.25, true)).toBe("keys");
    expect(shownColumnDisplay("all", 0.2, true)).toBe("names");
    expect(shownColumnDisplay("all", 0.1, true)).toBe("names");
  });

  test("CV-25.3 the canvas menu's choice still applies when it draws less than the zoom", () => {
    expect(shownColumnDisplay("keys", 1, true)).toBe("keys");
    expect(shownColumnDisplay("names", 1, true)).toBe("names");
    expect(shownColumnDisplay("names", 0.4, true)).toBe("names");
    expect(shownColumnDisplay("keys", 0.1, true)).toBe("names");
  });
});
