// The pure parts of relationships on the canvas: the drawing rule for new links (RL-01), kinds
// read from the shown ends (RL-02), where the popup goes (RL-03.2), the right-angle route and
// its bend point (RL-09) and the line notation (RL-10). The editor's side is in
// apps/web/tests/e2e/relationships.spec.ts.
import type { Relationship } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import {
  areLinked,
  cardinalityOf,
  cardinalityOperations,
  newRelationshipOperation,
  type LinkEnd,
} from "./relationship-kinds.ts";
import { endLabel, relationshipEnds } from "./relationship-notation.ts";
import {
  choosePopupPlacement,
  compactPopupSize,
  popupRectangle,
  type ScreenRect,
} from "./relationship-popup-placement.ts";
import { relationshipRoute, routeHalfway, type Box } from "./relationship-route.ts";

const postsUserId: LinkEnd = {
  tableId: "posts",
  columnId: "posts-user",
  isPrimaryKey: false,
  isNullable: true,
};
const usersId: LinkEnd = {
  tableId: "users",
  columnId: "users-id",
  isPrimaryKey: true,
  isNullable: false,
};
const usersEmail: LinkEnd = {
  tableId: "users",
  columnId: "users-email",
  isPrimaryKey: false,
  isNullable: false,
};
const categoriesParent: LinkEnd = {
  tableId: "categories",
  columnId: "categories-parent",
  isPrimaryKey: false,
  isNullable: true,
};
const categoriesId: LinkEnd = {
  tableId: "categories",
  columnId: "categories-id",
  isPrimaryKey: true,
  isNullable: false,
};

describe("drawing a relationship", () => {
  test("RL-01.1 the end that is not a primary key holds the foreign key, whichever way it was drawn", () => {
    for (const [source, target] of [
      [postsUserId, usersId],
      [usersId, postsUserId],
    ]) {
      const operation = newRelationshipOperation(source!, target!, "r-new");
      expect(operation).toMatchObject({
        op: "relationship.add",
        relationship: {
          id: "r-new",
          kind: "many_to_one",
          from: { table_id: "posts", column_ids: ["posts-user"] },
          to: { table_id: "users", column_ids: ["users-id"] },
          from_optional: true,
        },
      });
    }
    // Neither is a primary key: the column dragged from holds the foreign key.
    expect(newRelationshipOperation(usersEmail, postsUserId, "r-other")).toMatchObject({
      relationship: { from: { column_ids: ["users-email"] }, to: { column_ids: ["posts-user"] } },
    });
  });

  test("RL-01.1 a self-reference links two columns of the same table", () => {
    expect(newRelationshipOperation(categoriesParent, categoriesId, "r-self")).toMatchObject({
      relationship: {
        from: { table_id: "categories", column_ids: ["categories-parent"] },
        to: { table_id: "categories", column_ids: ["categories-id"] },
      },
    });
  });

  test("RL-01.2 dropping on the same column makes nothing, nor does linking columns linked already", () => {
    expect(newRelationshipOperation(usersId, { ...usersId }, "r-none")).toBeNull();
    const existing = [{ from: { column_id: "posts-user" }, to: { column_id: "users-id" } }];
    expect(areLinked(existing, "users-id", "posts-user")).toBe(true);
    expect(areLinked(existing, "posts-user", "users-email")).toBe(false);
  });
});

describe("relationship kinds", () => {
  const manyToOne: Pick<Relationship, "id" | "kind"> = { id: "r", kind: "many_to_one" };

  test("RL-02.1 one-to-many is stored as many-to-one with the ends swapped", () => {
    // The foreign key end (from) shown on the right: picking 1:N keeps it, N:1 swaps the ends.
    expect(cardinalityOf(manyToOne, "to")).toBe("1:N");
    expect(cardinalityOperations(manyToOne, "1:N", "to")).toEqual([]);
    expect(cardinalityOperations(manyToOne, "N:1", "to")).toEqual([
      { op: "relationship.swap", id: "r" },
    ]);
    // Shown with the foreign key on the left, 1:N moves the many side to the right.
    expect(cardinalityOf(manyToOne, "from")).toBe("N:1");
    expect(cardinalityOperations(manyToOne, "1:N", "from")).toEqual([
      { op: "relationship.swap", id: "r" },
    ]);
    // Never a stored one-to-many: every choice is many_to_one or one_to_one.
    expect(cardinalityOperations(manyToOne, "1:1", "from")).toEqual([
      { op: "relationship.update", id: "r", set: { kind: "one_to_one" } },
    ]);
    const oneToOne = { id: "r", kind: "one_to_one" as const };
    expect(cardinalityOf(oneToOne, "from")).toBe("1:1");
    expect(cardinalityOperations(oneToOne, "1:N", "to")).toEqual([
      { op: "relationship.update", id: "r", set: { kind: "many_to_one" } },
    ]);
  });
});

describe("line notation", () => {
  test("RL-10.1 labels read 1, 0..1, 0..* and 1..* by kind and optional sides", () => {
    const labels = (kind: Relationship["kind"], isFromOptional: boolean, isToOptional: boolean) => {
      const ends = relationshipEnds(kind, isFromOptional, isToOptional);
      return [endLabel(ends.from), endLabel(ends.to)];
    };
    expect(labels("many_to_one", false, false)).toEqual(["1..*", "1"]);
    expect(labels("one_to_one", false, false)).toEqual(["1", "1"]);
    expect(labels("many_to_many", false, false)).toEqual(["1..*", "1..*"]);
  });

  test("RL-10.2 each optional side shows 0.. and the crow's foot circle at its own end", () => {
    // A nullable foreign key (a post may have no user): the posts end reads 0..* with the circle.
    const nullableForeignKey = relationshipEnds("many_to_one", true, false);
    expect(endLabel(nullableForeignKey.from)).toBe("0..*");
    expect(nullableForeignKey.from).toEqual({ isMany: true, isOptional: true });
    expect(endLabel(nullableForeignKey.to)).toBe("1");
    // An optional referenced side: the users end reads 0..1 with the circle.
    const optionalParent = relationshipEnds("many_to_one", false, true);
    expect(endLabel(optionalParent.to)).toBe("0..1");
    expect(optionalParent.to).toEqual({ isMany: false, isOptional: true });
    expect(endLabel(optionalParent.from)).toBe("1..*");
  });
});

describe("routing", () => {
  const users: Box = { left: 0, right: 240, top: 0, bottom: 86 };
  const posts: Box = { left: 400, right: 640, top: 200, bottom: 286 };

  function isRightAngled(points: { x: number; y: number }[]): boolean {
    return points
      .slice(1)
      .every((end, position) => end.x === points[position]!.x || end.y === points[position]!.y);
  }

  test("RL-09.1 lines route at right angles from the facing sides and follow a moved table", () => {
    const route = relationshipRoute(
      { box: posts, rowY: 247 },
      { box: users, rowY: 47 },
      false,
      null,
    );
    expect(isRightAngled(route.points)).toBe(true);
    expect(route.fromEnd).toMatchObject({ x: 400, y: 247, side: "left" });
    expect(route.toEnd).toMatchObject({ x: 240, y: 47, side: "right" });
    expect(route.path).toContain("Q");
    // Moved to the far left, the posts table is left from its right side.
    const moved = relationshipRoute(
      { box: { left: -600, right: -360, top: 200, bottom: 286 }, rowY: 247 },
      { box: users, rowY: 47 },
      false,
      null,
    );
    expect(moved.fromEnd.side).toBe("right");
    expect(moved.toEnd.side).toBe("left");
    expect(isRightAngled(moved.points)).toBe(true);
  });

  test("RL-09.2 the route passes through the bend point at right angles; no bend is the automatic route", () => {
    const automatic = relationshipRoute(
      { box: posts, rowY: 247 },
      { box: users, rowY: 47 },
      false,
      null,
    );
    const bend = { dx: 0, dy: -200 };
    const bent = relationshipRoute(
      { box: posts, rowY: 247 },
      { box: users, rowY: 47 },
      false,
      bend,
    );
    const point = { x: automatic.middle.x + bend.dx, y: automatic.middle.y + bend.dy };
    expect(bent.middle).toEqual(point);
    expect(isRightAngled(bent.points)).toBe(true);
    const passesThrough = bent.points.slice(1).some((end, position) => {
      const start = bent.points[position]!;
      return (
        Math.min(start.x, end.x) <= point.x &&
        point.x <= Math.max(start.x, end.x) &&
        Math.min(start.y, end.y) <= point.y &&
        point.y <= Math.max(start.y, end.y)
      );
    });
    expect(passesThrough).toBe(true);
    expect(bent.automaticMiddle).toEqual(automatic.middle);
  });

  test("RL-09.1 a self-reference leaves and enters the same table on its right side", () => {
    const route = relationshipRoute({ box: users, rowY: 73 }, { box: users, rowY: 47 }, true, null);
    expect(route.fromEnd.side).toBe("right");
    expect(route.toEnd.side).toBe("right");
    expect(Math.max(...route.points.map((point) => point.x))).toBeGreaterThan(users.right);
  });

  test("RL-04.1 the direction cue sits halfway along the line, pointing from the foreign key", () => {
    const halfway = routeHalfway([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ]);
    expect(halfway).toEqual({ point: { x: 50, y: 0 }, direction: { x: 1, y: 0 } });
  });
});

describe("popup placement", () => {
  const view = { width: 1200, height: 800 };
  const overlaps = (first: ScreenRect, second: ScreenRect) =>
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height;

  test("RL-03.2 the popup stays in view and covers neither of the two tables when there is room", () => {
    // Two tables one above the other, the bend point between them: above and below are taken.
    const upper: ScreenRect = { x: 500, y: 150, width: 240, height: 200 };
    const lower: ScreenRect = { x: 500, y: 420, width: 240, height: 200 };
    const point = { x: 620, y: 385 };
    const placement = choosePopupPlacement({
      point,
      endTables: [upper, lower],
      otherTables: [],
      linePoints: [
        { x: 740, y: 300 },
        { x: 760, y: 300 },
        { x: 760, y: 470 },
        { x: 740, y: 470 },
      ],
      view,
      isExpanded: false,
    });
    const rectangle = popupRectangle(point, placement, compactPopupSize);
    expect(overlaps(rectangle, upper)).toBe(false);
    expect(overlaps(rectangle, lower)).toBe(false);
    expect(rectangle.x).toBeGreaterThanOrEqual(8);
    expect(rectangle.x + rectangle.width).toBeLessThanOrEqual(view.width - 8);
    expect(rectangle.y).toBeGreaterThanOrEqual(56);
  });

  test("RL-03.2 with room right above the point, the popup goes there", () => {
    const placement = choosePopupPlacement({
      point: { x: 600, y: 400 },
      endTables: [
        { x: 100, y: 350, width: 200, height: 100 },
        { x: 900, y: 350, width: 200, height: 100 },
      ],
      otherTables: [],
      linePoints: [
        { x: 300, y: 400 },
        { x: 900, y: 400 },
      ],
      view,
      isExpanded: false,
    });
    expect(placement).toEqual({ side: "above", alignment: "center", distance: 0 });
  });
});
