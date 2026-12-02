// Relationships on the real canvas, through the core (01-canvas-editor.md, RL and CV-09): drawing
// from a column's connection point, the popup, the selected line, the context menu, several
// lines on a row, routing and the bend point, and the line notation. What the core stores and
// SQL writes is proven in src/lib/core/ts-core/relationship-acceptance.test.ts, and the pure
// drawing rules in src/lib/features/canvas/relationship-drawing.test.ts.
import { readFileSync } from "node:fs";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { chooseMenuItem, openDiagramFile, tableNode } from "./canvas-diagrams";
import { blogFileText } from "./diagram-files";

type SavedRelationship = {
  id: string;
  kind: string;
  from: { table_id: string; column_ids: string[] };
  to: { table_id: string; column_ids: string[] };
  from_optional: boolean;
  to_optional: boolean;
  on_delete: string | null;
  on_update: string | null;
};

type SavedDiagram = {
  settings: { relationship_style: string };
  schema: { relationships: SavedRelationship[] };
  layout: {
    relationships: Record<string, { bend?: { dx: number; dy: number }; flow_reversed?: true }>;
  };
};

const users = "01a2291d-7571-7137-9195-a41b879f8eca";
const usersId = "01a2291d-7571-7135-83ea-bf96620fc8df";
const usersEmail = "01a2291d-7571-7136-baea-0cf918346611";
const posts = "01a2291d-7571-713b-bbb7-9ca1f3ea590a";
const postsId = "01a2291d-7571-7138-8545-d1215b66fb7f";
const postsUserId = "01a2291d-7571-7139-b877-57b368dd625c";
const userPosts = "01a2291d-7571-713c-92d8-485eb53d0f32";

async function openBlog(page: Page) {
  await openDiagramFile(page, { id: JSON.parse(blogFileText).id, text: blogFileText }, "blog");
}

async function savedDiagram(page: Page): Promise<SavedDiagram> {
  const downloading = page.waitForEvent("download");
  await chooseMenuItem(page, "File", "Save to file");
  return JSON.parse(readFileSync(await (await downloading).path(), "utf8")) as SavedDiagram;
}

const edges = (page: Page) => page.locator("[data-relationship-edge]");
const edge = (page: Page, relationshipId: string) =>
  page.locator(`[data-relationship-edge="${relationshipId}"]`);
const popup = (page: Page) => page.getByTestId("relationship-popup");
const statusBar = (page: Page) => page.getByTestId("status-bar");

function columnRowOnCanvas(page: Page, tableId: string, columnId: string): Locator {
  return page.locator(`[data-table-node="${tableId}"] [data-column-row="${columnId}"]`);
}

/** The middle of an element, in page pixels. */
async function centerOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A point on a line, `share` of the way along it, in page pixels. */
async function linePoint(page: Page, relationshipId: string, share = 0.5) {
  return page
    .locator(`[data-relationship-hit-area="${relationshipId}"]`)
    .evaluate((element, wantedShare) => {
      const path = element as SVGPathElement;
      const point = path.getPointAtLength(path.getTotalLength() * wantedShare);
      const matrix = path.getScreenCTM()!;
      return {
        x: point.x * matrix.a + point.y * matrix.c + matrix.e,
        y: point.x * matrix.b + point.y * matrix.d + matrix.f,
      };
    }, share);
}

/**
 * A point on the line where the line itself is on top (not another line crossing it, the popup
 * or a table), in page pixels, or null when there is none.
 */
async function clickablePoint(page: Page, relationshipId: string) {
  return page
    .locator(`[data-relationship-hit-area="${relationshipId}"]`)
    .evaluate((element, wantedId) => {
      const path = element as SVGPathElement;
      const matrix = path.getScreenCTM()!;
      const length = path.getTotalLength();
      for (let step = 1; step < 40; step++) {
        const point = path.getPointAtLength((length * step) / 40);
        const x = point.x * matrix.a + point.y * matrix.c + matrix.e;
        const y = point.x * matrix.b + point.y * matrix.d + matrix.f;
        const hit = document.elementFromPoint(x, y)?.closest("[data-relationship-hit-area]");
        if (hit?.getAttribute("data-relationship-hit-area") === wantedId) {
          return { x, y };
        }
      }
      return null;
    }, relationshipId);
}

/** A line's path as its numbers, in order. */
async function pathNumbers(page: Page, relationshipId: string): Promise<number[]> {
  const path = await page
    .locator(`[data-relationship-edge="${relationshipId}"] .relationship-line`)
    .getAttribute("d");
  return (path ?? "").match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
}

/**
 * Whether two paths are the same route, within 2 pixels: handle positions settle by a pixel
 * once Svelte Flow has measured the nodes.
 */
function isSameRoute(first: number[], second: number[]): boolean {
  return (
    first.length === second.length &&
    first.every((value, position) => Math.abs(value - second[position]!) <= 2)
  );
}

async function clickLine(page: Page, relationshipId: string, share = 0.5) {
  const point = await linePoint(page, relationshipId, share);
  await page.mouse.click(point.x, point.y);
}

/** Drags from a column's connection point (its right handle) to a point. */
async function dragFromColumn(
  page: Page,
  tableId: string,
  columnId: string,
  to: { x: number; y: number },
) {
  const row = columnRowOnCanvas(page, tableId, columnId);
  await row.hover();
  const handle = await centerOf(row.locator(".svelte-flow__handle-right"));
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

test.describe("relationships on the canvas", () => {
  test("RL-01.1 dragging from a column's connection point to another table's column, or the same table's, links exactly those columns", async ({
    page,
  }) => {
    await openBlog(page);
    await expect(edges(page)).toHaveCount(1);
    // users.email to posts.id: posts.id is the primary key, so users.email holds the foreign key.
    await dragFromColumn(
      page,
      users,
      usersEmail,
      await centerOf(columnRowOnCanvas(page, posts, postsId)),
    );
    await expect(edges(page)).toHaveCount(2);
    await expect(statusBar(page)).toContainText("2 relationships");
    // A self-reference: posts.user_id to posts.id.
    await dragFromColumn(
      page,
      posts,
      postsUserId,
      await centerOf(columnRowOnCanvas(page, posts, postsId)),
    );
    await expect(edges(page)).toHaveCount(3);
    const relationships = (await savedDiagram(page)).schema.relationships;
    const ends = relationships.map((relationship) => [
      relationship.from.column_ids[0],
      relationship.to.column_ids[0],
    ]);
    expect(ends).toContainEqual([usersEmail, postsId]);
    expect(ends).toContainEqual([postsUserId, postsId]);
    const selfReference = relationships.find(
      (relationship) => relationship.from.table_id === posts && relationship.to.table_id === posts,
    );
    expect(selfReference?.kind).toBe("many_to_one");
  });

  test("RL-01.2 dropping on empty canvas or on the same column creates nothing", async ({
    page,
  }) => {
    await openBlog(page);
    const postsBox = (await tableNode(page, "posts").boundingBox())!;
    await dragFromColumn(page, users, usersEmail, {
      x: postsBox.x + postsBox.width / 2,
      y: postsBox.y + postsBox.height + 160,
    });
    await dragFromColumn(
      page,
      users,
      usersEmail,
      await centerOf(columnRowOnCanvas(page, users, usersEmail)),
    );
    await expect(edges(page)).toHaveCount(1);
    await expect(statusBar(page)).toContainText("1 relationships");
    await expect(
      page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" }),
    ).toBeDisabled();
  });

  test("RL-02.1 one-to-one, one-to-many and many-to-one; one-to-many is stored as many-to-one with the ends swapped", async ({
    page,
  }) => {
    await openBlog(page);
    await clickLine(page, userPosts);
    // users is further left, so the popup shows users on the left: posts (the foreign key) is
    // the many side, on the right.
    const kinds = popup(page).getByRole("radiogroup", { name: "Relationship kind" });
    await expect(kinds.getByRole("radio", { name: "1:N" })).toHaveAttribute("aria-checked", "true");
    await kinds.getByRole("radio", { name: "1:1" }).click();
    await expect(kinds.getByRole("radio", { name: "1:1" })).toHaveAttribute("aria-checked", "true");
    let saved = (await savedDiagram(page)).schema.relationships[0]!;
    expect([saved.kind, saved.from.column_ids[0]]).toEqual(["one_to_one", postsUserId]);
    // N:1 with users on the left makes users the many side: stored many-to-one from users.
    await kinds.getByRole("radio", { name: "N:1" }).click();
    await expect(kinds.getByRole("radio", { name: "N:1" })).toHaveAttribute("aria-checked", "true");
    saved = (await savedDiagram(page)).schema.relationships[0]!;
    expect([saved.kind, saved.from.column_ids[0], saved.to.column_ids[0]]).toEqual([
      "many_to_one",
      usersId,
      postsUserId,
    ]);
  });

  test("RL-03.1 clicking a line opens a popup to change its kind, optional sides, on delete and on update, swap ends and delete it", async ({
    page,
  }) => {
    await openBlog(page);
    await clickLine(page, userPosts);
    await expect(popup(page)).toBeVisible();
    await popup(page).getByRole("button", { name: "Options" }).click();
    await popup(page).getByRole("button", { name: "optional: posts.user_id" }).click();
    await expect(
      popup(page).getByRole("button", { name: "required: posts.user_id" }),
    ).toBeVisible();
    await popup(page).getByRole("combobox", { name: "On update" }).selectOption("restrict");
    await popup(page).getByRole("radio", { name: "1:1" }).click();
    await popup(page).getByRole("button", { name: "Swap ends" }).click();
    await expect(popup(page).getByRole("combobox", { name: "On update" })).toHaveValue("restrict");
    let saved = (await savedDiagram(page)).schema.relationships[0]!;
    expect(saved).toMatchObject({
      kind: "one_to_one",
      from: { column_ids: [usersId] },
      to: { column_ids: [postsUserId] },
      to_optional: false,
      on_update: "restrict",
    });
    await popup(page).getByRole("button", { name: "Delete" }).click();
    await expect(edges(page)).toHaveCount(0);
    await expect(popup(page)).toHaveCount(0);
    saved = (await savedDiagram(page)).schema.relationships[0]!;
    expect(saved).toBeUndefined();
  });

  test("RL-03.2 the popup is placed so it covers neither of the line's two tables", async ({
    page,
  }) => {
    // A screen with room beside the tables for the popup with every option.
    await page.setViewportSize({ width: 1600, height: 1000 });
    await openBlog(page);
    for (const isExpanded of [false, true]) {
      await clickLine(page, userPosts);
      if (isExpanded) {
        await popup(page).getByRole("button", { name: "Options" }).click();
      }
      const popupBox = (await popup(page).boundingBox())!;
      for (const tableName of ["users", "posts"]) {
        const tableBox = (await tableNode(page, tableName).boundingBox())!;
        const isOverlapping =
          popupBox.x < tableBox.x + tableBox.width &&
          tableBox.x < popupBox.x + popupBox.width &&
          popupBox.y < tableBox.y + tableBox.height &&
          tableBox.y < popupBox.y + popupBox.height;
        expect(isOverlapping, `${tableName} is covered (expanded: ${isExpanded})`).toBe(false);
      }
      await page.keyboard.press("Escape");
    }
  });

  test("RL-04.1 a selected line shows its direction and highlights its two columns", async ({
    page,
  }) => {
    await openBlog(page);
    await clickLine(page, userPosts);
    const direction = edge(page, userPosts).locator("[data-relationship-direction]");
    await expect(direction).toBeAttached();
    expect(await direction.evaluate((element) => getComputedStyle(element).animationName)).toBe(
      "relationship-flow",
    );
    await expect(columnRowOnCanvas(page, posts, postsUserId)).toHaveClass(/is-relationship-end/);
    await expect(columnRowOnCanvas(page, users, usersId)).toHaveClass(/is-relationship-end/);
    await expect(columnRowOnCanvas(page, users, usersEmail)).not.toHaveClass(/is-relationship-end/);
    // With reduced motion the direction stays, without moving.
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await direction.evaluate((element) => getComputedStyle(element).animationName)).toBe(
      "none",
    );
    expect(await direction.evaluate((element) => getComputedStyle(element).strokeDasharray)).toBe(
      "7px, 4px",
    );
  });

  test("RL-04.2 the popup's arrow points the way the dashes flow and reverses them as one undo step, saved", async ({
    page,
  }) => {
    await openBlog(page);
    await clickLine(page, userPosts);
    await popup(page).getByRole("button", { name: "Options" }).click();
    const arrow = popup(page).locator("[data-flow-direction]");
    const line = edge(page, userPosts).locator("[data-relationship-direction]");
    // By default the dashes flow from the foreign key (posts.user_id) to users.id.
    await expect(arrow).toHaveAttribute("title", /flows from posts\.user_id to users\.id/);
    const startDirection = await arrow.getAttribute("data-flow-direction");
    await expect(line).not.toHaveClass(/relationship-flow-reversed/);

    await arrow.click();
    await expect(arrow).toHaveAttribute("title", /flows from users\.id to posts\.user_id/);
    await expect(arrow).not.toHaveAttribute("data-flow-direction", startDirection!);
    await expect(line).toHaveClass(/relationship-flow-reversed/);
    expect(await line.evaluate((element) => getComputedStyle(element).animationDirection)).toBe(
      "reverse",
    );
    expect((await savedDiagram(page)).layout.relationships[userPosts]?.flow_reversed).toBe(true);

    const toolbar = page.getByRole("toolbar", { name: "Canvas controls" });
    await toolbar.getByRole("button", { name: "Undo" }).click();
    await expect(line).not.toHaveClass(/relationship-flow-reversed/);
    await expect(arrow).toHaveAttribute("data-flow-direction", startDirection!);
    expect((await savedDiagram(page)).layout.relationships[userPosts]).toBeUndefined();
  });

  test("RL-05.1 right-clicking a line offers Delete, which removes it as one undo step", async ({
    page,
  }) => {
    await openBlog(page);
    const point = await linePoint(page, userPosts);
    await page.mouse.click(point.x, point.y, { button: "right" });
    // The design preview's line menu names it Delete.
    await page.getByRole("menuitem", { name: /^Delete/ }).click();
    await expect(edges(page)).toHaveCount(0);
    await page
      .getByRole("toolbar", { name: "Canvas controls" })
      .getByRole("button", { name: "Undo" })
      .click();
    await expect(edges(page)).toHaveCount(1);
    await expect(
      page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" }),
    ).toBeDisabled();
  });

  test("RL-07.1 on delete and on update take cascade, restrict, set null, set default or no action, and are saved", async ({
    page,
  }) => {
    await openBlog(page);
    await clickLine(page, userPosts);
    await popup(page).getByRole("button", { name: "Options" }).click();
    for (const [label, value] of [
      ["cascade", "cascade"],
      ["restrict", "restrict"],
      ["set null", "set_null"],
      ["set default", "set_default"],
      ["no action", "no_action"],
    ] as const) {
      await popup(page).getByRole("combobox", { name: "On delete" }).selectOption({ label });
      await popup(page).getByRole("combobox", { name: "On update" }).selectOption({ label });
      await expect(popup(page).getByRole("combobox", { name: "On update" })).toHaveValue(value);
      const saved = (await savedDiagram(page)).schema.relationships[0]!;
      expect([saved.on_delete, saved.on_update]).toEqual([value, value]);
    }
  });

  test("RL-08.1 several lines on one column meet at the row's middle and each can be clicked", async ({
    page,
  }) => {
    await openBlog(page);
    await dragFromColumn(
      page,
      users,
      usersEmail,
      await centerOf(columnRowOnCanvas(page, posts, postsId)),
    );
    await expect(edges(page)).toHaveCount(2);
    await page.keyboard.press("Escape");
    // Both lines now end on posts' left side: users.email at posts.id, users.id from posts.user_id.
    // A third line on users.id: posts.id to users.id.
    await dragFromColumn(
      page,
      posts,
      postsId,
      await centerOf(columnRowOnCanvas(page, users, usersId)),
    );
    await expect(edges(page)).toHaveCount(3);
    await page.keyboard.press("Escape");
    const lineIds = await edges(page).evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-relationship-edge")!),
    );
    const usersIdLines = [];
    for (const lineId of lineIds) {
      const end = await linePoint(page, lineId, 1);
      usersIdLines.push({ lineId, end });
    }
    // The two lines ending on users.id meet at the row's middle, as the design preview draws
    // them: grouped by the table side they end on, each side has one end height.
    const endsBySide = new Map<number, number[]>();
    for (const { end } of usersIdLines) {
      const side = Math.round(end.x);
      endsBySide.set(side, [...(endsBySide.get(side) ?? []), Math.round(end.y)]);
    }
    const sharedRowEnds = [...endsBySide.values()].find((heights) => heights.length === 2);
    expect(sharedRowEnds).toBeDefined();
    expect(new Set(sharedRowEnds).size).toBe(1);
    // Each line has a part of its own that a click selects.
    for (const lineId of lineIds) {
      const point = await clickablePoint(page, lineId);
      expect(point, `no part of ${lineId} can be clicked`).not.toBeNull();
      await page.mouse.click(point!.x, point!.y);
      await expect(edge(page, lineId)).toHaveClass(/is-selected/);
      for (const otherId of lineIds.filter((candidate) => candidate !== lineId)) {
        await expect(edge(page, otherId)).not.toHaveClass(/is-selected/);
      }
      // Closes the popup, which may sit over the next line.
      await page.keyboard.press("Escape");
    }
  });

  test("RL-09.1 lines route at right angles with rounded corners and follow a table live while it moves", async ({
    page,
  }) => {
    await openBlog(page);
    const line = page.locator(`[data-relationship-edge="${userPosts}"] .relationship-line`);
    const before = (await line.getAttribute("d"))!;
    // Only straight runs (L) and rounded corners (Q): no curves between the tables.
    expect(before).toMatch(/^M[\d.\- ]+( [LQ][\d.\- ]+)+$/);
    expect(before).toContain("Q");
    const header = await centerOf(tableNode(page, "posts").locator(".table-header"));
    await page.mouse.move(header.x, header.y);
    await page.mouse.down();
    await page.mouse.move(header.x + 60, header.y + 140, { steps: 10 });
    // Still dragging: the line has followed the table already.
    const during = (await line.getAttribute("d"))!;
    expect(during).not.toBe(before);
    await page.mouse.up();
    const saved = await savedDiagram(page);
    expect(saved.layout.relationships).toEqual({});
  });

  test("RL-09.2 dragging a line moves its bend point, saved as one undo step; double-clicking resets it", async ({
    page,
  }) => {
    await openBlog(page);
    const automatic = await pathNumbers(page, userPosts);
    const isAutomatic = async () => isSameRoute(await pathNumbers(page, userPosts), automatic);
    const start = await linePoint(page, userPosts);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 10, start.y + 180, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator(`[data-relationship-grip="${userPosts}"]`)).toBeVisible();
    await expect.poll(isAutomatic).toBe(false);
    const bend = (await savedDiagram(page)).layout.relationships[userPosts]?.bend;
    expect(bend).toBeDefined();
    // Snapped to the grid (12) and moved down.
    expect(bend!.dy % 12).toBe(0);
    expect(bend!.dy).toBeGreaterThan(0);
    // One undo step takes the bend back, and redo brings it again.
    await page
      .getByRole("toolbar", { name: "Canvas controls" })
      .getByRole("button", { name: "Undo" })
      .click();
    await expect.poll(isAutomatic).toBe(true);
    await page
      .getByRole("toolbar", { name: "Canvas controls" })
      .getByRole("button", { name: "Redo" })
      .click();
    await expect.poll(isAutomatic).toBe(false);
    await clickLine(page, userPosts);
    const grip = await centerOf(page.locator(`[data-relationship-grip="${userPosts}"]`));
    await page.mouse.dblclick(grip.x, grip.y);
    await expect.poll(isAutomatic).toBe(true);
    expect((await savedDiagram(page)).layout.relationships).toEqual({});
  });

  test("RL-10.1 the line notation setting switches the ends between labels and crow's foot markers", async ({
    page,
  }) => {
    await openBlog(page);
    const lineEnds = edge(page, userPosts).locator("[data-relationship-end]");
    await expect(lineEnds).toHaveText(["0..*", "0..1"]);
    await chooseMenuItem(page, "File", "Diagram settings");
    await page.getByRole("radio", { name: "Crow's foot" }).check();
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(edge(page, userPosts).locator("text.relationship-label")).toHaveCount(0);
    await expect(edge(page, userPosts).locator('[data-marker="many"]')).toHaveCount(1);
    await expect(edge(page, userPosts).locator('[data-marker="one"]')).toHaveCount(1);
    expect((await savedDiagram(page)).settings.relationship_style).toBe("crows_foot");
  });

  test("RL-10.2 each optional side shows 0.. or the crow's foot circle at its own end", async ({
    page,
  }) => {
    await openBlog(page);
    // The blog's line has both sides optional.
    await expect(edge(page, userPosts).locator('[data-relationship-end="from"]')).toHaveText(
      "0..*",
    );
    await expect(edge(page, userPosts).locator('[data-relationship-end="to"]')).toHaveText("0..1");
    // posts.user_id required: the posts end (the foreign key's) loses its 0.
    await clickLine(page, userPosts);
    await popup(page).getByRole("button", { name: "Options" }).click();
    await popup(page).getByRole("button", { name: "optional: posts.user_id" }).click();
    await expect(edge(page, userPosts).locator('[data-relationship-end="from"]')).toHaveText(
      "1..*",
    );
    await expect(edge(page, userPosts).locator('[data-relationship-end="to"]')).toHaveText("0..1");
    await chooseMenuItem(page, "File", "Diagram settings");
    await page.getByRole("radio", { name: "Crow's foot" }).check();
    await page.getByRole("button", { name: "Apply" }).click();
    await expect(edge(page, userPosts).locator('[data-optional-mark="from"]')).toHaveCount(0);
    await expect(edge(page, userPosts).locator('[data-optional-mark="to"]')).toHaveCount(1);
    // Optional again: the circle comes back at the posts end.
    await clickLine(page, userPosts);
    await popup(page).getByRole("button", { name: "required: posts.user_id" }).click();
    await expect(edge(page, userPosts).locator('[data-optional-mark="from"]')).toHaveCount(1);
  });

  test("CV-09.1 selecting a table highlights all its relationships and dims none of the others", async ({
    page,
  }) => {
    await openBlog(page);
    await dragFromColumn(
      page,
      posts,
      postsUserId,
      await centerOf(columnRowOnCanvas(page, posts, postsId)),
    );
    await expect(edges(page)).toHaveCount(2);
    await page.keyboard.press("Escape");
    const lineIds = await edges(page).evaluateAll((elements) =>
      elements.map((element) => element.getAttribute("data-relationship-edge")!),
    );
    const selfReference = lineIds.find((lineId) => lineId !== userPosts)!;
    const opacityOf = (lineId: string) =>
      edge(page, lineId)
        .locator(".relationship-line")
        .evaluate((element) => getComputedStyle(element).opacity);
    const plainOpacity = await opacityOf(userPosts);
    await tableNode(page, "users").locator(".table-header").click();
    await expect(edge(page, userPosts)).toHaveClass(/is-highlighted/);
    await expect(edge(page, selfReference)).not.toHaveClass(/is-highlighted/);
    expect(await opacityOf(selfReference)).toBe(plainOpacity);
    await tableNode(page, "posts").locator(".table-header").click();
    await expect(edge(page, userPosts)).toHaveClass(/is-highlighted/);
    await expect(edge(page, selfReference)).toHaveClass(/is-highlighted/);
  });

  test("RL-01.1 a column's Link to links it to a column picked by name, by keyboard", async ({
    page,
  }) => {
    await openBlog(page);
    await tableNode(page, "users").locator(".table-header").click();
    await page
      .getByRole("list", { name: "Columns of users" })
      .getByRole("button", { name: "More actions for column email" })
      .click();
    await page.getByRole("menuitem", { name: /^Link to/ }).click();
    await page.getByRole("combobox", { name: "Find a table or column" }).fill("posts.id");
    await expect(page.getByRole("option", { name: "posts.id" })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(edges(page)).toHaveCount(2);
    const ends = (await savedDiagram(page)).schema.relationships.map((relationship) => [
      relationship.from.column_ids[0],
      relationship.to.column_ids[0],
    ]);
    expect(ends).toContainEqual([usersEmail, postsId]);
  });
});
