// Arrange on the real actions (SE-10.1), against the temporary TypeScript core in a real Web
// Worker: every align and spread is one undo step named for the tables, undo puts every table
// back, a locked table keeps its place, and spreading needs three or more tables.
import type { Column, Id } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test, vi } from "vitest";

import blogFileText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { LayoutState } from "#lib/state/layout-state.svelte.ts";
import { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { Alignment, DistributeAxis } from "#lib/features/canvas-ui/arrange-tables.ts";

import { TableActions } from "./table-actions.svelte.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

type Box = { x: number; y: number; w: number; h: number };

/** The blog with a third table added, scattered so no edge, center or gap is already equal. */
async function openThreeTables(dialect = "postgresql") {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(
    new TextEncoder().encode(
      blogFileText.replace('"dialect": "postgresql"', `"dialect": "${dialect}"`),
    ).buffer as ArrayBuffer,
  );
  const index = new DiagramIndex();
  await index.load(session);
  session.onChange((change) => index.applyChange(change));
  const actions = new TableActions({
    session,
    index,
    selection: new SelectionState(),
    layout: new LayoutState(),
    isEditable: () => true,
  });
  const thirdId = (await actions.addTableAt({ x: 0, y: 0 }))!;
  const tableIds = [...(await session.objectIndex())]
    .filter((entry) => entry.kind === "table")
    .map((entry) => entry.id);
  expect(tableIds).toHaveLength(3);
  const scattered = [
    { x: 0, y: 0 },
    { x: 410, y: 130 },
    { x: 1000, y: 70 },
  ];
  await actions.moveTables(
    tableIds.map((id, position) => ({ id, ...scattered[position]! })),
    "scattered",
  );
  const boxes = async (): Promise<Map<Id, Box>> =>
    new Map(
      (await session.objectIndex())
        .filter((entry) => entry.kind === "table")
        .map((entry) => [entry.id, { x: entry.x, y: entry.y, w: entry.w, h: entry.h }]),
    );
  return { session, actions, tableIds, thirdId, boxes };
}

const alignmentEdges: Record<Alignment, (box: Box) => number> = {
  left: (box) => box.x,
  center: (box) => box.x + box.w / 2,
  right: (box) => box.x + box.w,
  top: (box) => box.y,
  middle: (box) => box.y + box.h / 2,
  bottom: (box) => box.y + box.h,
};

/** A table's columns as the core holds them. */
async function columnsOf(session: CoreSession, tableId: Id): Promise<Column[]> {
  const detail = await session.objectDetail(tableId);
  return detail.kind === "table" ? detail.table.columns : [];
}

describe("add a table on the real actions", () => {
  for (const [dialect, type, isUnsigned] of [
    ["mysql", "int", true],
    ["mariadb", "int", true],
    ["postgresql", "bigint", false],
  ] as const) {
    test(`TB-02.1 a new ${dialect} table's id is ${type}${isUnsigned ? " unsigned" : ""}`, async () => {
      const { session, thirdId } = await openThreeTables(dialect);
      expect(await columnsOf(session, thirdId)).toMatchObject([
        { name: "id", type: { name: type }, unsigned: isUnsigned, primary_key: true },
      ]);
    });
  }

  test("DM-05.4 a new MySQL table's id takes the default column type once one is chosen", async () => {
    const { session, actions } = await openThreeTables("mysql");
    const varchar = { name: "varchar", params: [100], array_dims: 0 };
    await session.apply("Settings changed", [
      { op: "settings.update", set: { default_column_type: varchar } },
    ]);
    await vi.waitFor(() => expect(session.defaultColumnType).toEqual(varchar));
    const tableId = (await actions.addTableAt({ x: 0, y: 900 }))!;
    expect(await columnsOf(session, tableId)).toMatchObject([
      { name: "id", type: varchar, unsigned: false },
    ]);
  });
});

describe("arrange tables on the real actions", () => {
  test("SE-10.1 each align is one undo step named N tables aligned, and undo puts every table back", async () => {
    const { session, actions, tableIds, boxes } = await openThreeTables();
    const before = await boxes();
    for (const alignment of Object.keys(alignmentEdges) as Alignment[]) {
      await actions.alignTables(tableIds, alignment);
      const after = await boxes();
      const edges = tableIds.map((id) => alignmentEdges[alignment](after.get(id)!));
      for (const edge of edges) {
        expect(Math.abs(edge - edges[0]!)).toBeLessThanOrEqual(1);
      }
      expect(session.history.undoLabel).toBe("3 tables aligned");
      await session.undo();
      expect(await boxes()).toEqual(before);
      expect(session.history.undoLabel).toBe("scattered");
    }
  });

  test("SE-10.1 equal gaps across and down are one undo step named N tables spread evenly", async () => {
    const { session, actions, tableIds, boxes } = await openThreeTables();
    const before = await boxes();
    for (const axis of ["horizontal", "vertical"] as DistributeAxis[]) {
      await actions.distributeTables(tableIds, axis);
      const after = await boxes();
      const sorted = tableIds
        .map((id) => after.get(id)!)
        .sort((first, second) => (axis === "horizontal" ? first.x - second.x : first.y - second.y));
      const gaps = sorted
        .slice(1)
        .map((box, position) =>
          axis === "horizontal"
            ? box.x - (sorted[position]!.x + sorted[position]!.w)
            : box.y - (sorted[position]!.y + sorted[position]!.h),
        );
      expect(Math.abs(gaps[0]! - gaps[1]!)).toBeLessThanOrEqual(1);
      expect(session.history.undoLabel).toBe("3 tables spread evenly");
      await session.undo();
      expect(await boxes()).toEqual(before);
      expect(session.history.undoLabel).toBe("scattered");
    }
  });

  test("SE-10.1 a locked table keeps its place while the others align and spread", async () => {
    const { session, actions, tableIds, boxes } = await openThreeTables();
    const lockedId = tableIds[1]!;
    await actions.setTablesLocked([lockedId], true);
    const before = await boxes();

    await actions.alignTables(tableIds, "right");
    const aligned = await boxes();
    expect(aligned.get(lockedId)).toEqual(before.get(lockedId));
    // The locked table counts in the geometry, so the others line up with the furthest right edge.
    const furthestRight = Math.max(...tableIds.map((id) => before.get(id)!.x + before.get(id)!.w));
    for (const id of tableIds.filter((tableId) => tableId !== lockedId)) {
      const box = aligned.get(id)!;
      expect(box.x + box.w).toBe(furthestRight);
    }
    await session.undo();
    expect(await boxes()).toEqual(before);

    await actions.distributeTables(tableIds, "horizontal");
    expect((await boxes()).get(lockedId)).toEqual(before.get(lockedId));
  });

  test("SE-10.1 spreading two tables changes nothing", async () => {
    const { session, actions, tableIds, boxes } = await openThreeTables();
    const before = await boxes();
    const labelBefore = session.history.undoLabel;
    await actions.distributeTables(tableIds.slice(0, 2), "horizontal");
    await actions.distributeTables(tableIds.slice(0, 2), "vertical");
    expect(await boxes()).toEqual(before);
    expect(session.history.undoLabel).toBe(labelBefore);
  });
});

describe("table width by keyboard on the real actions", () => {
  test("TH-04.1 Alt+arrow steps change a table's width, a run of them is one undo step", async () => {
    const { session, actions, thirdId, boxes } = await openThreeTables();
    const before = (await boxes()).get(thirdId)!;
    const undoLabelBefore = session.history.undoLabel;

    await Promise.all([
      actions.stepTableWidth(thirdId, 12, 100),
      actions.stepTableWidth(thirdId, 12, 100),
      actions.stepTableWidth(thirdId, 12, 100),
    ]);
    expect((await boxes()).get(thirdId)!.w).toBe(before.w + 36);
    expect(session.history.undoLabel).toBe("Table resized");

    await session.undo();
    expect((await boxes()).get(thirdId)!.w).toBe(before.w);
    expect(session.history.undoLabel).toBe(undoLabelBefore);
  });

  test("TH-04.1 a table never narrows below its minimum width, and a locked one keeps its width", async () => {
    const { actions, tableIds, thirdId, boxes } = await openThreeTables();
    const before = (await boxes()).get(thirdId)!;
    expect(await actions.stepTableWidth(thirdId, -before.w, before.w - 12)).toBe(true);
    expect((await boxes()).get(thirdId)!.w).toBe(before.w - 12);
    expect(await actions.stepTableWidth(thirdId, -12, before.w - 12)).toBe(false);

    const lockedId = tableIds[0]!;
    await actions.setTablesLocked([lockedId], true);
    const lockedWidth = (await boxes()).get(lockedId)!.w;
    expect(await actions.stepTableWidth(lockedId, 12, 100)).toBe(false);
    expect((await boxes()).get(lockedId)!.w).toBe(lockedWidth);
  });
});
