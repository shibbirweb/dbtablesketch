// A column's links for its menu's Edit link items (TH-04.1).
import type { RelationshipRender } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { linksOfColumn } from "./attached-links.ts";

function relationship(
  id: string,
  from: [string, string],
  to: [string, string],
): RelationshipRender {
  return {
    kind: "relationship",
    id,
    name: null,
    relationship_kind: "many_to_one",
    from: { table_id: from[0], column_id: from[1] },
    to: { table_id: to[0], column_id: to[1] },
    from_optional: false,
    to_optional: false,
    color: null,
    bend: null,
    route: null,
    flow_reversed: false,
  };
}

const relationships = [
  relationship("orders-users", ["orders", "orders.user_id"], ["users", "users.id"]),
  relationship("posts-users", ["posts", "posts.author_id"], ["users", "users.id"]),
  relationship("orders-shops", ["orders", "orders.shop_id"], ["shops", "shops.id"]),
  relationship("users-manager", ["users", "users.manager_id"], ["users", "users.id"]),
];

describe("linksOfColumn", () => {
  test("TH-04.1 a key column lists every link that ends on it, with the column at the other end", () => {
    expect(linksOfColumn(relationships, "users", "users.id")).toEqual([
      { relationshipId: "orders-users", otherTableId: "orders", otherColumnId: "orders.user_id" },
      { relationshipId: "posts-users", otherTableId: "posts", otherColumnId: "posts.author_id" },
      { relationshipId: "users-manager", otherTableId: "users", otherColumnId: "users.manager_id" },
    ]);
  });

  test("TH-04.1 a foreign key lists its own link only, and an unlinked column none", () => {
    expect(linksOfColumn(relationships, "orders", "orders.user_id")).toEqual([
      { relationshipId: "orders-users", otherTableId: "users", otherColumnId: "users.id" },
    ]);
    expect(linksOfColumn(relationships, "orders", "orders.total")).toEqual([]);
  });
});
