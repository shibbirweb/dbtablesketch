import { tick } from "svelte";
import { describe, expect, test } from "vitest";

import { type CanvasCallbacks, CanvasState } from "./canvas-state.svelte.ts";

describe("the lasso's tables", () => {
  test("PF-01.5 a released lasso selects its tables and keeps them touched until the update after the selection", async () => {
    const canvas = new CanvasState({} as CanvasCallbacks);
    canvas.lassoTableIds = new Set(["users", "orders"]);
    let selectedTableIds: string[] = [];

    canvas.releaseLasso((tableIds) => {
      selectedTableIds = tableIds;
    });

    // In the update that selects them, their cards still read as touched, so none drops its
    // selected look before the selection reaches its node.
    expect(selectedTableIds.sort()).toEqual(["orders", "users"]);
    expect(canvas.isInLasso("users")).toBe(true);
    await tick();
    await Promise.resolve();
    expect(canvas.isInLasso("users")).toBe(false);
    expect(canvas.lassoTableIds.size).toBe(0);
  });

  test("PF-01.5 a lasso drawn again before the release clears keeps its own tables", async () => {
    const canvas = new CanvasState({} as CanvasCallbacks);
    canvas.lassoTableIds = new Set(["users"]);

    canvas.releaseLasso(() => {});
    canvas.lassoTableIds = new Set(["orders"]);
    await tick();
    await Promise.resolve();

    expect(canvas.isInLasso("orders")).toBe(true);
  });
});

describe("compare mode's marks", () => {
  const noMarks = {
    table: new Map(),
    column: new Map(),
    relationship: new Map(),
    group: new Map(),
    note: new Map(),
  };

  test("VH-05.2 a marked object has its mark's color, and the others lose their own", () => {
    const canvas = new CanvasState({} as CanvasCallbacks, {
      isViewOnly: true,
      changeMarks: { ...noMarks, table: new Map([["orders", "removed"]]) },
    });
    expect(canvas.changeOf("table", "orders")).toBe("removed");
    expect(canvas.changeOf("group", "orders")).toBeUndefined();
    expect(canvas.colorOf("table", "orders", "#2563eb")).toBe("var(--change-removed)");
    expect(canvas.colorOf("table", "users", "#2563eb")).toBe("var(--muted-foreground)");
  });

  test("VH-05.2 outside compare mode every object keeps its color", () => {
    const canvas = new CanvasState({} as CanvasCallbacks);
    expect(canvas.changeOf("table", "users")).toBeUndefined();
    expect(canvas.colorOf("table", "users", "#2563eb")).toBe("var(--table-blue)");
  });
});
