import { tableColorPalette } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { nextGroupColor } from "./note-and-group-actions.ts";

const hex = (name: string): string => tableColorPalette.find((color) => color.name === name)!.hex;

describe("the color of a new group", () => {
  test("GR-09.4 a new group takes the next of the 12 colors after the last group's, skipping colors other groups use while one is free, so two new groups never look the same", () => {
    expect(nextGroupColor([])).toBe(hex("blue"));
    expect(nextGroupColor([hex("blue")])).toBe(hex("sky"));
    // Teal is used, so green follows cyan.
    expect(nextGroupColor([hex("teal"), hex("cyan")])).toBe(hex("green"));
    // Two new groups in a row never share a color.
    const groupColors: string[] = [hex("amber")];
    for (let count = 0; count < 11; count++) {
      groupColors.push(nextGroupColor(groupColors));
    }
    expect(new Set(groupColors).size).toBe(12);
    // With every color used, the next in turn.
    expect(nextGroupColor(groupColors)).toBe(
      tableColorPalette[
        (tableColorPalette.findIndex((color) => color.hex === groupColors.at(-1)) + 1) % 12
      ]!.hex,
    );
  });
});
