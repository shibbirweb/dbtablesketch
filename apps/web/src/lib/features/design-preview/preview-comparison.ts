// What compare mode shows in the design preview (VH-05.2): the online shop and the same shop some
// weeks later, whichever version is compared and whatever was edited. The pair is the one the
// core's `diff` is proven on (packages/core-protocol/fixtures/document-diff/online-shop.*.dbts.json;
// preview-comparison.test.ts compares them). It is made from the sample here, since the two files
// would add their whole size to the app.
import type { Column, Diagram, Relationship } from "@dbtablesketch/core-protocol";

import type { CompareSide } from "#lib/features/version-history/compare/compare-side.ts";

import { documentFromSample } from "./preview-document.ts";
import { previewSampleFor } from "./preview-samples.ts";

/** The shop as the older version has it. */
export function olderShop(): Diagram {
  const diagram = structuredClone(
    documentFromSample(previewSampleFor("online-shop"), {
      id: "online-shop",
      name: "Online shop",
    }),
  );
  diagram.layout.relationships["orders.user_id->users.id"] = { bend: { dx: 0, dy: 40 } };
  return diagram;
}

function newColumn(
  tableId: string,
  name: string,
  type: Column["type"],
  fields: Partial<Column> = {},
): Column {
  return {
    id: `${tableId}.${name}`,
    name,
    type,
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...fields,
  };
}

const plainType = (name: string, ...params: number[]): Column["type"] => ({
  name,
  params,
  array_dims: 0,
});

function wishlistLine(columnName: string, targetTableId: string): Relationship {
  return {
    id: `wishlists.${columnName}->${targetTableId}.id`,
    name: null,
    kind: "many_to_one",
    from: { table_id: "wishlists", column_ids: [`wishlists.${columnName}`] },
    to: { table_id: targetTableId, column_ids: [`${targetTableId}.id`] },
    from_optional: false,
    to_optional: true,
    on_delete: "cascade",
    on_update: null,
    color: null,
    comment: "",
  };
}

function byId<Item extends { id: string }>(items: readonly Item[], id: string): Item {
  const found = items.find((item) => item.id === id);
  if (found === undefined) {
    throw new Error(`The online shop has no ${id}.`);
  }
  return found;
}

/** The shop some weeks later: something of every kind added, changed and removed. */
export function newerShop(older: Diagram): Diagram {
  const diagram = structuredClone(older);
  const { schema, layout } = diagram;
  const table = (tableId: string) => byId(schema.tables, tableId);
  const column = (tableId: string, name: string) =>
    byId(table(tableId).columns, `${tableId}.${name}`);

  // Removed
  schema.tables = schema.tables.filter(
    ({ id }) => id !== "user_profiles" && id !== "archived_orders",
  );
  schema.relationships = schema.relationships.filter(
    ({ id }) => id !== "user_profiles.user_id->users.id",
  );
  schema.groups = schema.groups.filter(({ id }) => id !== "supply");
  schema.notes = schema.notes.filter(({ id }) => id !== "note-ungrouped");
  table("users").columns = table("users").columns.filter(({ id }) => id !== "users.phone");
  delete layout.tables.user_profiles;
  delete layout.tables.archived_orders;
  delete layout.groups.supply;
  delete layout.notes["note-ungrouped"];

  // Changed
  byId(schema.enums, "payment_method").values.push({ name: "cash_on_delivery", comment: "" });
  Object.assign(column("users", "email"), {
    name: "email_address",
    type: plainType("varchar", 320),
  });
  column("products", "price_cents").type = plainType("bigint");
  table("categories").columns.reverse();
  table("supplier_warehouses").group_id = null;
  table("suppliers").group_id = null;
  byId(schema.relationships, "orders.user_id->users.id").on_delete = "cascade";
  byId(schema.groups, "accounts").name = "Customers";
  byId(schema.notes, "note-review-key").content = "reviews: one review per user and product.";
  layout.tables.audit_events!.x = -460;

  // Added
  schema.enums.push({
    id: "wishlist_visibility",
    schema_id: null,
    name: "wishlist_visibility",
    values: [
      { name: "private", comment: "" },
      { name: "shared", comment: "" },
    ],
    comment: "",
  });
  table("users").columns.push(
    newColumn("users", "last_seen_at", plainType("timestamptz"), { nullable: true }),
  );
  table("orders").checks.push({
    id: "orders.total_cents.check",
    name: "orders_total_positive",
    expression: "total_cents >= 0",
  });
  table("products").columns.splice(3, 0, newColumn("products", "sku", plainType("varchar", 40)));
  table("products").indexes.push({
    id: "products.sku.index",
    name: "products_sku",
    kind: "unique",
    method: null,
    parts: [{ column_id: "products.sku", order: "asc" }],
    comment: "",
  });
  schema.tables.push({
    id: "wishlists",
    schema_id: null,
    name: "wishlists",
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns: [
      newColumn("wishlists", "id", plainType("uuid"), { primary_key: true }),
      newColumn("wishlists", "user_id", plainType("uuid")),
      newColumn("wishlists", "product_id", plainType("uuid")),
      newColumn("wishlists", "visibility", { enum_id: "wishlist_visibility", array_dims: 0 }),
      newColumn("wishlists", "created_at", plainType("timestamptz")),
    ],
    indexes: [],
    checks: [],
    records: null,
  });
  schema.relationships.push(
    wishlistLine("user_id", "users"),
    wishlistLine("product_id", "products"),
  );
  schema.notes.push({
    id: "note-wishlists",
    name: null,
    content: "A wishlist can be shared by its link.",
    color: "yellow",
    font_size: "s",
    group_id: null,
  });
  layout.tables.wishlists = { x: 1000, y: 70, width: 240, collapsed: false, locked: false };
  layout.notes["note-wishlists"] = { x: 1290, y: 70, width: 220, height: 110 };
  return diagram;
}

function bytesOf(diagram: Diagram): ArrayBuffer {
  return new TextEncoder().encode(JSON.stringify(diagram)).buffer as ArrayBuffer;
}

/** The current diagram is the later shop, and every version the older one (VH-08.2). */
export async function readPreviewSide(side: CompareSide): Promise<ArrayBuffer> {
  const older = olderShop();
  return bytesOf(side.kind === "current" ? newerShop(older) : older);
}
