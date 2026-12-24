import { describe, expect, test } from "vitest";

import { changeBetween } from "./code-text-change.ts";

describe("the change between two texts", () => {
  test("equal texts have none", () => {
    expect(changeBetween("Table a {}", "Table a {}")).toBeNull();
  });

  test.each([
    ["", "Table a {}"],
    ["Table a {}", ""],
    ["Table a {}\n", "Table a {}\nTable b {}\n"],
    ["id int\nid int\n", "id int\n"],
    ["name text", "nickname text"],
    ["note: '🙂'", "note: '🙃'"],
    ["🙂🙂", "🙂"],
  ])("%j becomes %j", (before, after) => {
    const change = changeBetween(before, after)!;
    expect(before.slice(0, change.from) + change.insert + before.slice(change.to)).toBe(after);
    for (const part of [change.insert, before.slice(change.from, change.to)]) {
      expect(part.isWellFormed()).toBe(true);
    }
  });

  test("only what differs is replaced", () => {
    expect(changeBetween("Table users {\n  id int\n}", "Table users {\n  id bigint\n}")).toEqual({
      from: 19,
      to: 19,
      insert: "big",
    });
  });
});
