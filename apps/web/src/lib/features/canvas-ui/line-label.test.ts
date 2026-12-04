import { describe, expect, test } from "vitest";

import { defaultConstraintName, isLineLabels, kindLabel, lineLabelText } from "./line-label.ts";

const ordersToUsers = {
  kind: "many_to_one" as const,
  constraintName: null,
  fromTableName: "orders",
  fromColumnName: "user_id",
};

describe("line labels", () => {
  test("RL-10.3 no label when lines are not labelled", () => {
    expect(lineLabelText("none", ordersToUsers, "postgresql")).toBeNull();
  });

  test("RL-10.3 the kind label is 1:1 or N:1, and N:M for many to many", () => {
    expect(lineLabelText("kind", ordersToUsers, "postgresql")).toBe("N:1");
    expect(kindLabel("one_to_one")).toBe("1:1");
    expect(kindLabel("many_to_many")).toBe("N:M");
  });

  test("RL-10.3 the constraint name is the relationship's own, else the dialect's default naming", () => {
    expect(lineLabelText("name", ordersToUsers, "postgresql")).toBe("orders_user_id_fkey");
    expect(lineLabelText("name", ordersToUsers, "mysql")).toBe("fk_orders_user_id");
    expect(defaultConstraintName("mariadb", "orders", "user_id")).toBe("fk_orders_user_id");
    expect(defaultConstraintName("sqlite", "orders", "user_id")).toBe("orders_user_id_fkey");
    expect(
      lineLabelText("name", { ...ordersToUsers, constraintName: "orders_owner" }, "mysql"),
    ).toBe("orders_owner");
    expect(lineLabelText("name", { ...ordersToUsers, constraintName: "" }, "mysql")).toBe(
      "fk_orders_user_id",
    );
  });

  test("RL-10.3 only the three choices are line label choices", () => {
    expect(["none", "kind", "name", "all"].filter(isLineLabels)).toEqual(["none", "kind", "name"]);
  });
});
