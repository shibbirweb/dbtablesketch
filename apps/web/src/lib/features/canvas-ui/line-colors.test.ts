import { tableColorPalette } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { lineColorChoices } from "./line-colors.ts";

describe("line colors", () => {
  test("RL-13.1 the line color choices are the 12 table colors in the palette's order", () => {
    expect(lineColorChoices).toHaveLength(12);
    expect(lineColorChoices.map((choice) => choice.name)).toEqual(
      tableColorPalette.map((color) => color.name),
    );
    expect(lineColorChoices[3]).toEqual({
      name: "teal",
      label: "Teal",
      swatch: "var(--table-teal)",
    });
  });
});
