import { describe, expect, test } from "vitest";

import { tabStopIndex, versionListAction } from "./version-list-keys.ts";

function press(key: string, modifiers: Partial<KeyboardEvent> = {}) {
  return { key, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...modifiers };
}

describe("the keys of the versions list", () => {
  test("VH-02.4 Up, Down, Home and End move between versions and stop at the ends", () => {
    const targets = (key: string) =>
      [0, 1, 2].map((index) => versionListAction(press(key), index, 3));
    const moves = (indexes: number[]) => indexes.map((index) => ({ kind: "move", index }));
    expect(targets("ArrowUp")).toEqual(moves([0, 0, 1]));
    expect(targets("ArrowDown")).toEqual(moves([1, 2, 2]));
    expect(targets("Home")).toEqual(moves([0, 0, 0]));
    expect(targets("End")).toEqual(moves([2, 2, 2]));
  });

  test("VH-02.4 Shift+F10 and the menu key open the version's menu, other keys do nothing", () => {
    expect(versionListAction(press("F10", { shiftKey: true }), 0, 3)).toEqual({ kind: "openMenu" });
    expect(versionListAction(press("ContextMenu"), 0, 3)).toEqual({ kind: "openMenu" });
    expect(versionListAction(press("F10"), 0, 3)).toBeNull();
    expect(versionListAction(press("Enter"), 0, 3)).toBeNull();
    expect(versionListAction(press("ArrowDown", { altKey: true }), 0, 3)).toBeNull();
  });

  test("VH-02.4 after a deletion the Tab stop is the next version, or the last one", () => {
    expect(tabStopIndex(["c", "b", "a"], null)).toBe(0);
    expect(tabStopIndex(["d", "c", "b", "a"], { id: "b", index: 1 })).toBe(2);
    expect(tabStopIndex(["c", "a"], { id: "b", index: 1 })).toBe(1);
    expect(tabStopIndex(["c", "b"], { id: "a", index: 2 })).toBe(1);
    expect(tabStopIndex([], { id: "a", index: 0 })).toBe(-1);
  });
});
