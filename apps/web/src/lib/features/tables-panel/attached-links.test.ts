// A column's links for its menu's Edit link items (TH-04.1) and its link pills (RL-08.2).
import type {
  Column,
  ObjectDetail,
  Relationship,
  RelationshipKind,
  RelationshipRender,
  Table,
} from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import {
  attachedLinksOf,
  cardinalityFromSide,
  foreignKeyColumnIdsOf,
  linkCountOfTable,
  linksOfColumn,
} from "./attached-links.ts";

function relationship(
  id: string,
  from: [string, string],
  to: [string, string],
  details: { kind?: RelationshipKind; isFromOptional?: boolean } = {},
): RelationshipRender {
  return {
    kind: "relationship",
    id,
    name: null,
    relationship_kind: details.kind ?? "many_to_one",
    from: { table_id: from[0], column_id: from[1] },
    to: { table_id: to[0], column_id: to[1] },
    from_optional: details.isFromOptional ?? false,
    to_optional: false,
    color: null,
    bend: null,
    route: null,
    flow_reversed: false,
  };
}

const relationships = [
  relationship("orders-users", ["orders", "orders.user_id"], ["users", "users.id"], {
    isFromOptional: true,
  }),
  relationship("posts-users", ["posts", "posts.author_id"], ["users", "users.id"]),
  relationship("orders-shops", ["orders", "orders.shop_id"], ["shops", "shops.id"]),
  relationship("users-manager", ["users", "users.manager_id"], ["users", "users.id"]),
  relationship("users-profiles", ["profiles", "profiles.user_id"], ["users", "users.id"], {
    kind: "one_to_one",
  }),
];

describe("linksOfColumn", () => {
  test("TH-04.1 a key column lists every link that ends on it, with the column at the other end", () => {
    expect(
      linksOfColumn(relationships, "users", "users.id").map((link) => [
        link.relationshipId,
        link.otherTableId,
        link.otherColumnId,
      ]),
    ).toEqual([
      ["orders-users", "orders", "orders.user_id"],
      ["posts-users", "posts", "posts.author_id"],
      ["users-manager", "users", "users.manager_id"],
      ["users-profiles", "profiles", "profiles.user_id"],
    ]);
  });

  test("TH-04.1 a foreign key lists its own link only, and an unlinked column none", () => {
    expect(linksOfColumn(relationships, "orders", "orders.user_id")).toEqual([
      {
        relationshipId: "orders-users",
        otherTableId: "users",
        otherColumnId: "users.id",
        isFromThisColumn: true,
        kindFromThisSide: "N:1",
        isOptional: true,
      },
    ]);
    expect(linksOfColumn(relationships, "orders", "orders.total")).toEqual([]);
  });

  test("RL-08.2 a link reads N:1 from its foreign key and 1:N from the key it points at", () => {
    const [fromForeignKey] = linksOfColumn(relationships, "posts", "posts.author_id");
    expect(fromForeignKey?.isFromThisColumn).toBe(true);
    expect(fromForeignKey?.kindFromThisSide).toBe("N:1");
    const toKey = linksOfColumn(relationships, "users", "users.id").find(
      (link) => link.relationshipId === "posts-users",
    );
    expect(toKey?.isFromThisColumn).toBe(false);
    expect(toKey?.kindFromThisSide).toBe("1:N");
  });

  test("RL-08.2 optional shows only on the optional foreign key's side", () => {
    const toKey = linksOfColumn(relationships, "users", "users.id").find(
      (link) => link.relationshipId === "orders-users",
    );
    expect(toKey?.isOptional).toBe(false);
    expect(linksOfColumn(relationships, "orders", "orders.user_id")[0]?.isOptional).toBe(true);
    expect(linksOfColumn(relationships, "posts", "posts.author_id")[0]?.isOptional).toBe(false);
  });

  test("RL-08.2 a self relationship gives each of its two columns the link once, in its direction", () => {
    expect(linksOfColumn(relationships, "users", "users.manager_id")).toEqual([
      expect.objectContaining({
        relationshipId: "users-manager",
        otherColumnId: "users.id",
        isFromThisColumn: true,
        kindFromThisSide: "N:1",
      }),
    ]);
    const toKey = linksOfColumn(relationships, "users", "users.id").filter(
      (link) => link.relationshipId === "users-manager",
    );
    expect(toKey).toEqual([
      expect.objectContaining({ otherColumnId: "users.manager_id", isFromThisColumn: false }),
    ]);
  });
});

describe("cardinalityFromSide", () => {
  test("RL-08.2 one to one reads 1:1 from both sides, many to one N:1 and 1:N, many to many N:N", () => {
    expect(cardinalityFromSide("one_to_one", true)).toBe("1:1");
    expect(cardinalityFromSide("one_to_one", false)).toBe("1:1");
    expect(cardinalityFromSide("many_to_one", true)).toBe("N:1");
    expect(cardinalityFromSide("many_to_one", false)).toBe("1:N");
    expect(cardinalityFromSide("many_to_many", true)).toBe("N:N");
    expect(cardinalityFromSide("many_to_many", false)).toBe("N:N");
  });
});

describe("linkCountOfTable", () => {
  test("RL-08.2 counts every relationship that touches the table, a self relationship once", () => {
    expect(linkCountOfTable("users", relationships)).toBe(4);
    expect(linkCountOfTable("orders", relationships)).toBe(2);
    expect(linkCountOfTable("shops", relationships)).toBe(1);
  });

  test("RL-08.2 a table without lines counts none", () => {
    expect(linkCountOfTable("settings", relationships)).toBe(0);
  });
});

describe("foreignKeyColumnIdsOf", () => {
  test("RL-08.2 every column a line starts at is a foreign key, and the key it points at is not", () => {
    expect([...foreignKeyColumnIdsOf(relationships)]).toEqual([
      "orders.user_id",
      "posts.author_id",
      "orders.shop_id",
      "users.manager_id",
      "profiles.user_id",
    ]);
  });
});

function column(id: string, name: string): Column {
  return {
    id,
    name,
    type: { name: "integer", params: [], array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
  };
}

function table(id: string, name: string, columns: Column[]): Table {
  return {
    id,
    schema_id: null,
    name,
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns,
    indexes: [],
    checks: [],
    records: null,
  };
}

function relationshipDetail(id: string, actions: Pick<Relationship, "on_delete" | "on_update">) {
  return {
    kind: "relationship",
    relationship: { id, ...actions } as Relationship,
  } satisfies ObjectDetail;
}

describe("attachedLinksOf", () => {
  const users = table("users", "users", [column("users.id", "id")]);
  const orders = table("orders", "orders", [column("orders.user_id", "user_id")]);
  const posts = table("posts", "posts", [column("posts.author_id", "author_id")]);
  const details = new Map<string, ObjectDetail>([
    ["orders", { kind: "table", table: orders }],
    ["posts", { kind: "table", table: posts }],
    ["orders-users", relationshipDetail("orders-users", { on_delete: "cascade", on_update: null })],
    [
      "posts-users",
      relationshipDetail("posts-users", { on_delete: "set_null", on_update: "restrict" }),
    ],
  ]);
  const session = {
    relationshipEnds: async () => relationships.slice(0, 2),
    objectDetail: async (id: string) => {
      const detail = details.get(id);
      if (!detail) {
        throw new Error(`no ${id}`);
      }
      return detail;
    },
  } as unknown as CoreSession;

  test("RL-08.2 each link has the other end's names, its direction, kind and on delete and on update", async () => {
    expect(await attachedLinksOf(session, users, users.columns[0]!)).toEqual([
      {
        relationshipId: "orders-users",
        otherLabel: "orders.user_id",
        isFromThisColumn: false,
        kindFromThisSide: "1:N",
        isOptional: false,
        onDelete: "cascade",
        onUpdate: null,
      },
      {
        relationshipId: "posts-users",
        otherLabel: "posts.author_id",
        isFromThisColumn: false,
        kindFromThisSide: "1:N",
        isOptional: false,
        onDelete: "set_null",
        onUpdate: "restrict",
      },
    ]);
  });

  test("RL-08.2 the foreign key's link reads from its side, optional when its end is", async () => {
    const otherDetails = new Map(details);
    otherDetails.set("users", { kind: "table", table: users });
    const foreignKeySession = {
      relationshipEnds: async () => relationships.slice(0, 1),
      objectDetail: async (id: string) => otherDetails.get(id),
    } as unknown as CoreSession;
    expect(await attachedLinksOf(foreignKeySession, orders, orders.columns[0]!)).toEqual([
      {
        relationshipId: "orders-users",
        otherLabel: "users.id",
        isFromThisColumn: true,
        kindFromThisSide: "N:1",
        isOptional: true,
        onDelete: "cascade",
        onUpdate: null,
      },
    ]);
  });
});
