// What compare mode counts, marks, steps to and says (VH-05.2, VH-05.3), on the pairs the core's
// `diff` is proven on (packages/core-protocol/fixtures/document-diff/).
import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { compareSides } from "./compare-marks.ts";

const pairsFolder = new URL(
  "../../../../../../../packages/core-protocol/fixtures/document-diff/",
  import.meta.url,
);
const pairNames = readdirSync(pairsFolder)
  .filter((fileName) => fileName.endsWith(".diff.json"))
  .map((fileName) => fileName.replace(".diff.json", ""));

function comparePair(pairName: string) {
  const readBytes = (side: string) =>
    new Uint8Array(readFileSync(new URL(`${pairName}.${side}.dbts.json`, pairsFolder))).buffer;
  const difference = JSON.parse(
    readFileSync(new URL(`${pairName}.diff.json`, pairsFolder), "utf8"),
  );
  return compareSides(readBytes("base"), readBytes("other"), difference);
}

describe("the changes of the online shop pair", () => {
  const comparison = comparePair("online-shop");
  const idsOf = (mark: string) =>
    comparison.changes.filter((change) => change.mark === mark).map(({ object }) => object.id);
  const changeOf = (id: string) => comparison.changes.find(({ object }) => object.id === id)!;

  test("VH-05.2 a new or removed table is one change, and one that only holds changes is none", () => {
    expect(comparison.counts).toEqual({ added: 9, changed: 9, removed: 6 });
    expect(idsOf("added")).toContain("wishlists");
    expect(idsOf("added")).not.toContain("wishlists.id");
    expect(idsOf("removed")).toContain("user_profiles");
    expect(idsOf("removed")).not.toContain("user_profiles.birthday");
    expect(idsOf("changed")).toContain("categories");
    expect(idsOf("changed")).not.toContain("users");
  });

  test("VH-05.2 every drawn object that differs is marked, a table that holds a change too", () => {
    const { marks } = comparison;
    expect(marks.table.get("users")).toBe("changed");
    expect(marks.table.get("wishlists")).toBe("added");
    expect(marks.table.get("archived_orders")).toBe("removed");
    expect(marks.table.get("payments")).toBeUndefined();
    expect(marks.column.get("users.email")).toBe("changed");
    expect(marks.column.get("users.phone")).toBe("removed");
    expect(marks.column.get("wishlists.id")).toBe("added");
    expect(marks.relationship.get("orders.user_id->users.id")).toBe("changed");
    expect(marks.group.get("supply")).toBe("removed");
    expect(marks.note.get("note-wishlists")).toBe("added");
  });

  test("VH-05.3 each change has a place on the canvas", () => {
    const { placeOf } = comparison;
    expect(placeOf(changeOf("archived_orders"))).toEqual({ objectIds: ["archived_orders"] });
    expect(placeOf(changeOf("users.phone"))).toEqual({
      objectIds: ["users"],
      columnId: "users.phone",
    });
    expect(placeOf(changeOf("products.sku.index"))).toEqual({ objectIds: ["products"] });
    expect(placeOf(changeOf("orders.user_id->users.id"))).toEqual({
      objectIds: ["orders", "users"],
      relationshipId: "orders.user_id->users.id",
    });
    // An enum is shown at a column that has it.
    expect(placeOf(changeOf("wishlist_visibility"))).toEqual({
      objectIds: ["wishlists"],
      columnId: "wishlists.visibility",
    });
  });

  test("VH-05.3 each change is said in words", () => {
    const { describe: describeChange } = comparison;
    expect(describeChange(changeOf("users.email"))).toBe("Column email_address in users, changed");
    expect(describeChange(changeOf("archived_orders"))).toBe("Table archived_orders, removed");
    expect(describeChange(changeOf("orders.user_id->users.id"))).toBe(
      "Relationship orders.user_id to users.id, changed",
    );
    expect(describeChange(changeOf("note-review-key"))).toBe(
      "Note reviews: one review per user and product., changed",
    );
  });
});

describe.each(pairNames)("comparing %s", (pairName) => {
  test("VH-05.3 every counted change has a name and a place among what is drawn", () => {
    const { changes, counts, document, placeOf, describe: describeChange } = comparePair(pairName);
    expect(counts.added + counts.changed + counts.removed).toBe(changes.length);
    const drawnIds = new Set(
      [...document.schema.tables, ...document.schema.groups, ...document.schema.notes].map(
        ({ id }) => id,
      ),
    );
    for (const change of changes) {
      expect(describeChange(change)).toMatch(new RegExp(`^[A-Z][a-z]+ .+, ${change.mark}$`, "s"));
      const place = placeOf(change);
      // An enum no column has is nowhere on the canvas.
      if (change.object.kind !== "enum") {
        expect(place.objectIds.length).toBeGreaterThan(0);
      }
      expect(place.objectIds.every((id) => drawnIds.has(id))).toBe(true);
    }
  });
});
