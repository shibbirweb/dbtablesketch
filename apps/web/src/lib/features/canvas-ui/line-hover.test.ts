import { describe, expect, test } from "vitest";

import { lineHoverText } from "./line-hover.ts";

describe("lineHoverText", () => {
  test("RL-04.3 names both ends and the kind, foreign key end first", () => {
    expect(
      lineHoverText({
        kind: "many_to_one",
        fromTableName: "orders",
        fromColumnName: "user_id",
        toTableName: "users",
        toColumnName: "id",
      }),
    ).toBe("orders.user_id → users.id (N:1)");
    expect(
      lineHoverText({
        kind: "one_to_one",
        fromTableName: "user_profiles",
        fromColumnName: "user_id",
        toTableName: "users",
        toColumnName: "id",
      }),
    ).toBe("user_profiles.user_id → users.id (1:1)");
  });
});
