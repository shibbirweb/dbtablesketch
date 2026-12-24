// The lines of a text on the data dictionary's pages (DC-05.2).
import { describe, expect, test } from "vitest";

import { shareWidth } from "./column-widths.ts";
import { tidyText } from "./text-characters.ts";
import { wrapText } from "./wrap-text.ts";

/** Every character one wide. */
const linesOf = (text: string, width: number) =>
  wrapText(text, width, () => 1).map(({ start, end }) => text.slice(start, end));

describe("the lines of a text", () => {
  test("DC-05.2 break at spaces and at the text's own line breaks", () => {
    expect(linesOf("one two three", 7)).toEqual(["one two ", "three"]);
    expect(linesOf("one\n\ntwo", 7)).toEqual(["one", "", "two"]);
    expect(linesOf("", 7)).toEqual([""]);
  });

  test("DC-05.2 break a long name after a sign, else anywhere, and lose nothing", () => {
    expect(linesOf("customer_loyalty_program", 10)).toEqual(["customer_", "loyalty_", "program"]);
    expect(linesOf("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(linesOf("to customer_loyalty_program", 10)).toEqual([
      "to ",
      "customer_",
      "loyalty_",
      "program",
    ]);
    expect(linesOf("abc", 0.5)).toEqual(["a", "b", "c"]);
  });

  test("DC-05.2 never part a letter from its accent", () => {
    expect(linesOf("e\u0301e\u0301", 1)).toEqual(["e\u0301", "e\u0301"]);
  });

  test("DC-05.2 a text's spaces are one, and its line breaks stay", () => {
    expect(tidyText("  a \t b\u0000c \r\n  d\u2028e  ")).toBe("a b c\nd\ne");
  });
});

describe("the widths of a table's columns", () => {
  test("DC-05.2 narrow columns get what they ask for, and wide ones share the rest", () => {
    expect(shareWidth([10, 200, 300], 110)).toEqual([10, 50, 50]);
    expect(shareWidth([10, 20, 30], 100)).toEqual([10, 20, 70]);
  });
});
