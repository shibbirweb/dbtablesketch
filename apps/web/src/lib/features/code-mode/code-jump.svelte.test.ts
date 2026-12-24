// The jumps between the code and the canvas (CM-07), on a canvas and a text without a browser.
import { ChangeSet } from "@codemirror/state";
import type { DbmlBlock, DbmlBlockObject } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CodeJump, cursorPauseMilliseconds, isHeaderInView } from "./code-jump.svelte.ts";

const users: DbmlBlockObject = { kind: "table", id: "users" };
const orders: DbmlBlockObject = { kind: "table", id: "orders" };
const link: DbmlBlockObject = { kind: "relationship", id: "link" };
const blocks: DbmlBlock[] = [
  { from: 0, to: 20, name_from: 6, object: users },
  { from: 30, to: 50, name_from: 36, object: orders },
  { from: 60, to: 80, name_from: 65, object: link },
  { from: 90, to: 99, name_from: 90, object: null },
];

function setUp() {
  const located: unknown[] = [];
  const sync = {
    hasEditor: true,
    isAhead: false,
    locate: vi.fn(async (target: { table: string } | { position: () => number }) => {
      located.push("table" in target ? target.table : target.position());
      const found =
        "table" in target
          ? blocks.find(({ object }) => object?.id === target.table)
          : blocks.find(({ from, to }) => from <= target.position() && target.position() <= to);
      return found ?? null;
    }),
    jumpTo: vi.fn(),
  };
  const canvas = {
    selected: () => null,
    isBesideCode: () => true,
    showCode: vi.fn(),
    // As the page does: what is shown is selected, and the selection's change is heard.
    show: vi.fn((object: DbmlBlockObject) => jump.selectionChanged(object)),
  };
  const jump = new CodeJump(sync, canvas);
  const moveCursor = async (position: number) => {
    jump.cursorMoved(() => position);
    await vi.advanceTimersByTimeAsync(cursorPauseMilliseconds);
  };
  return { jump, sync, canvas, located, moveCursor };
}

describe("jumps between the code and the canvas", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("CM-07.1 a selected table puts the cursor at its name without the focus, and starts nothing back", async () => {
    const { jump, sync, canvas } = setUp();
    jump.selectionChanged(orders);
    await vi.runAllTimersAsync();
    expect(sync.jumpTo.mock.calls).toEqual([[36, { isFocused: false }]]);
    expect(canvas.show).not.toHaveBeenCalled();
    jump.selectionChanged(link);
    jump.selectionChanged(null);
    await vi.runAllTimersAsync();
    expect(sync.jumpTo).toHaveBeenCalledTimes(1);
  });

  test("CM-07.1 only the last of several selected tables is gone to", async () => {
    const { jump, sync } = setUp();
    jump.selectionChanged(orders);
    jump.selectionChanged(users);
    await vi.runAllTimersAsync();
    expect(sync.jumpTo.mock.calls).toEqual([[6, { isFocused: false }]]);
  });

  test("CM-07.2 the cursor in a block shows its table or relationship once, and never jumps itself", async () => {
    const { sync, canvas, moveCursor, located } = setUp();
    await moveCursor(5);
    await moveCursor(12);
    await moveCursor(20);
    expect(canvas.show.mock.calls).toEqual([[users]]);
    expect(located).toEqual([5]);
    await moveCursor(70);
    expect(canvas.show).toHaveBeenLastCalledWith(link);
    // Between blocks and in another kind of block the selection stays.
    await moveCursor(25);
    await moveCursor(95);
    expect(canvas.show).toHaveBeenCalledTimes(2);
    expect(sync.jumpTo).not.toHaveBeenCalled();
  });

  test("CM-07.2 a cursor passing through selects only where it rests", async () => {
    const { jump, canvas, moveCursor } = setUp();
    jump.cursorMoved(() => 5);
    await vi.advanceTimersByTimeAsync(cursorPauseMilliseconds - 20);
    await moveCursor(40);
    expect(canvas.show.mock.calls).toEqual([[orders]]);
  });

  test("CM-07.2 the block is known while text is typed in it and before it, not behind it", async () => {
    const { jump, moveCursor, located } = setUp();
    await moveCursor(35);
    jump.textChanged(
      ChangeSet.of(
        [
          { from: 0, insert: "// one\n" },
          { from: 45, insert: "x" },
        ],
        100,
      ),
    );
    await moveCursor(58);
    expect(located).toEqual([35]);
    jump.textChanged(ChangeSet.of({ from: 58, insert: "\nTable new {}" }, 108));
    await moveCursor(65);
    expect(located).toEqual([35, 65]);
  });

  test("CM-07.2 typing is not sent earlier for the selection, which waits for it", async () => {
    const { sync, canvas, moveCursor } = setUp();
    sync.isAhead = true;
    await moveCursor(5);
    await vi.advanceTimersByTimeAsync(500);
    expect(sync.locate).not.toHaveBeenCalled();
    sync.isAhead = false;
    await vi.advanceTimersByTimeAsync(cursorPauseMilliseconds);
    expect(canvas.show.mock.calls).toEqual([[users]]);
  });

  test("CM-07.2 what is selected on the canvas meanwhile wins, and the block can be chosen again", async () => {
    const { jump, sync, canvas, moveCursor } = setUp();
    jump.cursorMoved(() => 5);
    jump.selectionChanged(orders);
    await vi.runAllTimersAsync();
    expect(canvas.show).not.toHaveBeenCalled();
    expect(sync.jumpTo).toHaveBeenCalledTimes(1);
    jump.selectionChanged(null);
    await moveCursor(40);
    expect(canvas.show.mock.calls).toEqual([[orders]]);
  });

  test("CM-07.2 a table is out of view when the middle of its header is", () => {
    const view = { x: 100, y: 100, w: 400, h: 300 };
    expect(isHeaderInView({ x: 0, y: 120, w: 220 }, view)).toBe(true);
    expect(isHeaderInView({ x: 0, y: 120, w: 180 }, view)).toBe(false);
    expect(isHeaderInView({ x: 200, y: 60, w: 200 }, view)).toBe(false);
  });
});
