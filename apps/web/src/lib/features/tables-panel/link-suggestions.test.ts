// The column id to suggested link map behind the Tables list's link suggestion (RL-01.3).
import type { Issue } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { suggestedLinksByColumn } from "./link-suggestions.ts";

const unlinkedUserId: Issue = {
  code: "id_column_without_relationship",
  message: "reviews.user_id looks like a foreign key but has no relationship",
  object_ids: ["reviews", "reviews-user-id"],
  suggested_link: { table_id: "users", column_id: "users-id" },
};

describe("suggestedLinksByColumn", () => {
  test("RL-01.3 maps an unlinked _id column to the core's suggested target", () => {
    const suggestedLinks = suggestedLinksByColumn([unlinkedUserId]);
    expect(suggestedLinks.get("reviews-user-id")).toEqual({
      table_id: "users",
      column_id: "users-id",
    });
    expect(suggestedLinks.size).toBe(1);
  });

  test("RL-01.3 ignores other warnings and an issue without a target", () => {
    const suggestedLinks = suggestedLinksByColumn([
      {
        code: "foreign_key_without_index",
        message: "orders.user_id is a foreign key without an index",
        object_ids: ["orders", "orders-user-id"],
      },
      { ...unlinkedUserId, suggested_link: undefined },
      { ...unlinkedUserId, object_ids: ["reviews"] },
    ]);
    expect(suggestedLinks.size).toBe(0);
  });
});
