// Defaults that cast to an enum follow its new name (IM-11.2). The Rust core has the same cases
// (crates/dbtablesketch-core/src/operations/enum_casts_tests.rs).
import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import { defaultWithoutEnum, defaultWithRenamedEnum, type EnumTypeName } from "./enum-casts";

const inCore = (name: string): EnumTypeName => ({ schemaName: "core", name });
const withoutSchema = (name: string): EnumTypeName => ({ schemaName: null, name });

type RenameCase = [expression: string, before: EnumTypeName, after: EnumTypeName, expected: string];

const status = inCore("order_status");
const state = inCore("order_state");

const rewritten: RenameCase[] = [
  ["'new'::order_status", status, state, "'new'::order_state"],
  ["'new'::core.order_status", status, state, "'new'::core.order_state"],
  ['\'new\'::"core"."order_status"', status, state, "'new'::core.order_state"],
  ["'new'::Core.ORDER_Status", status, state, "'new'::core.order_state"],
  ["'new' :: order_status", status, state, "'new' :: order_state"],
  ["'{new}'::core.order_status[]", status, state, "'{new}'::core.order_state[]"],
  ["'{new}'::order_status[3] []", status, state, "'{new}'::order_state[3] []"],
  ["'new'::text::order_status", status, state, "'new'::text::order_state"],
  ["'new'::order_status", status, inCore("Order State"), "'new'::\"Order State\""],
  ["'new'::order_status", status, inCore("user"), "'new'::\"user\""],
  ['\'new\'::"a::""b"', inCore('a::"b'), inCore('c"d'), '\'new\'::"c""d"'],
  ["'new'::état", inCore("état"), state, "'new'::order_state"],
  // Another schema.
  [
    "'new'::core.order_status",
    status,
    { schemaName: "Sales", name: "order_status" },
    "'new'::\"Sales\".order_status",
  ],
  ["'new'::core.order_status", status, withoutSchema("order_status"), "'new'::order_status"],
  ["'new'::order_status", withoutSchema("order_status"), status, "'new'::core.order_status"],
  [
    "'new'::public.order_status",
    withoutSchema("order_status"),
    withoutSchema("order_state"),
    "'new'::public.order_state",
  ],
];

const kept: [expression: string, before: EnumTypeName, after: EnumTypeName][] = [
  // A name that only starts or ends like the enum's.
  ["'new'::order_status_old", status, state],
  ["'new'::old_order_status", status, state],
  // Another type, also one with the same name in another schema.
  ["'new'::text", status, state],
  ["'new'::billing.order_status", status, state],
  ["'new'::\"ORDER_STATUS\"", status, state],
  ["'new'::Order_Status", inCore("Order_Status"), state],
  // A cast in the middle, or in a text.
  ["coalesce('new'::order_status, 'old')", status, state],
  ["'new'::order_status::text", status, state],
  ["'::order_status'", status, state],
  ["order_status", status, state],
  ["'new'::", status, state],
  // The enum keeps its name.
  ["'new' :: \"order_status\"", status, status],
];

/** A shop whose `core.order_status` enum the first two columns of `orders` use. */
async function openShop() {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  const apply = (ops: Operation[]) =>
    client.request("apply", { label: "Edit", merge_key: null, ops });
  const defaults = async () => {
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    const diagram = JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
    return diagram.schema.tables[0]!.columns.map(
      (column) => column.default && "value" in column.default && column.default.value,
    );
  };
  const exportedSql = async () => {
    const options = { format: "sql" as const, scope: "all" as const, options: {} };
    return new TextDecoder().decode((await client.request("export", options)).bytes);
  };
  const columnWith = (name: string, type: object, value: string) => ({
    id: `c-${name}`,
    name,
    type,
    default: { kind: "expression", value },
  });
  const enumType = { enum_id: "e-status", array_dims: 0 };
  const text = { name: "text", params: [], array_dims: 0 };
  await client.request("new", { name: "Shop", dialect: "postgresql" });
  await apply([
    { op: "schema.add", schema: { id: "s-core", name: "core" } },
    {
      op: "enum.add",
      enum: {
        id: "e-status",
        schema_id: "s-core",
        name: "order_status",
        values: [{ name: "new", comment: "" }],
      },
    },
    {
      op: "table.add",
      table: {
        id: "t-orders",
        name: "orders",
        columns: [
          columnWith("status", enumType, "'new'::core.order_status"),
          columnWith("bare", enumType, "'new'::order_status"),
          columnWith("label", text, "'new'::core.order_status"),
        ],
      },
    },
  ] as Operation[]);
  return { client, apply, defaults, exportedSql };
}

describe("a default's cast to a renamed enum", () => {
  test.each(rewritten)("IM-11.2 %s takes the new name", (expression, before, after, expected) => {
    expect(defaultWithRenamedEnum(expression, before, after)).toBe(expected);
  });

  test.each(kept)("IM-11.2 %s is kept", (expression, before, after) => {
    expect(defaultWithRenamedEnum(expression, before, after)).toBe(expression);
  });

  test("enum.update renames the casts in the columns that use the enum, in one undo step", async () => {
    const client = new CoreClient(inProcessTransport(createTypescriptCore()));
    const apply = (ops: Operation[]) =>
      client.request("apply", { label: "Edit", merge_key: null, ops });
    const defaultsOf = async () => {
      const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
      const diagram = JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
      return diagram.schema.tables[0]!.columns.map(
        (column) => column.default && "value" in column.default && column.default.value,
      );
    };
    const sql = async () => {
      const { bytes } = await client.request("export", {
        format: "sql",
        scope: "all",
        options: {},
      });
      return new TextDecoder().decode(bytes);
    };
    await client.request("new", { name: "Shop", dialect: "postgresql" });
    const enumType = { enum_id: "e-status", array_dims: 0 };
    const text = { name: "text", params: [], array_dims: 0 };
    const cast = "'new'::order_status";
    await apply([
      { op: "schema.add", schema: { id: "s-core", name: "core" } },
      {
        op: "enum.add",
        enum: { id: "e-status", name: "order_status", values: [{ name: "new", comment: "" }] },
      },
      {
        op: "table.add",
        table: {
          id: "t-orders",
          name: "orders",
          columns: [
            {
              id: "c-status",
              name: "status",
              type: enumType,
              default: { kind: "expression", value: cast },
            },
            {
              id: "c-words",
              name: "words",
              type: enumType,
              default: { kind: "string", value: cast },
            },
            {
              id: "c-label",
              name: "label",
              type: text,
              default: { kind: "expression", value: cast },
            },
          ],
        },
      },
    ] as Operation[]);
    await apply([
      { op: "enum.update", id: "e-status", set: { name: "order_state", schema_id: "s-core" } },
    ]);
    const renamed = ["'new'::core.order_state", cast, cast];
    expect(await defaultsOf()).toEqual(renamed);
    expect(await sql()).toContain(
      "status core.order_state NOT NULL DEFAULT 'new'::core.order_state",
    );
    await client.request("undo", {});
    expect(await defaultsOf()).toEqual([cast, cast, cast]);
    await client.request("redo", {});
    expect(await defaultsOf()).toEqual(renamed);
    client.close();
  });
});

describe("a default's cast to an enum whose schema changes", () => {
  const before = ["'new'::core.order_status", "'new'::order_status", "'new'::core.order_status"];
  const changes: [title: string, operation: Operation, newDefault: string, column: string][] = [
    [
      "schema.update writes the schema's new name",
      { op: "schema.update", id: "s-core", set: { name: "Sales" } },
      "'new'::\"Sales\".order_status",
      'status "Sales".order_status NOT NULL DEFAULT \'new\'::"Sales".order_status',
    ],
    [
      "schema.delete takes the schema's name off",
      { op: "schema.delete", id: "s-core" },
      "'new'::order_status",
      "status order_status NOT NULL DEFAULT 'new'::order_status",
    ],
    [
      "objects.delete takes the schema's name off",
      { op: "objects.delete", ids: ["s-core"] },
      "'new'::order_status",
      "status order_status NOT NULL DEFAULT 'new'::order_status",
    ],
  ];

  test.each(changes)("%s, in one undo step", async (_title, operation, newDefault, column) => {
    const { client, apply, defaults, exportedSql } = await openShop();
    const touchedIds: string[] = [];
    client.on("changed", (event) => touchedIds.push(...event.ids));
    await apply([operation]);
    // Only the columns that use the enum change.
    const after = [newDefault, before[1], before[2]];
    expect(await defaults()).toEqual(after);
    expect(touchedIds).toContain("t-orders");
    expect(await exportedSql()).toContain(column);
    await client.request("undo", {});
    expect(await defaults()).toEqual(before);
    await client.request("redo", {});
    expect(await defaults()).toEqual(after);
    client.close();
  });

  test("a new comment changes no default", async () => {
    const { client, apply, defaults } = await openShop();
    await apply([{ op: "schema.update", id: "s-core", set: { comment: "Main" } }]);
    expect(await defaults()).toEqual(before);
    client.close();
  });
});

describe("a default whose enum goes", () => {
  const expression = (value: string) => ({ kind: "expression" as const, value });

  test.each([
    ["'new'::core.order_status", "new"],
    [" 'it''s new' :: \"core\".\"order_status\" ", "it's new"],
    ["''::order_status", ""],
    ["'a::b'::order_status", "a::b"],
  ])("DB-14.1 %s becomes the plain text", (value, text) => {
    expect(defaultWithoutEnum(expression(value), status)).toEqual({
      newDefault: { kind: "string", value: text },
      keepsCast: false,
    });
  });

  test.each([
    "'{new}'::core.order_status[]",
    "lower('NEW')::order_status",
    "'n' || 'ew'::order_status",
    "'new'::text::order_status",
    "E'new'::order_status",
    "NULL::order_status",
  ])("DB-14.1 %s is kept and said to be", (value) => {
    expect(defaultWithoutEnum(expression(value), status)).toEqual({
      newDefault: expression(value),
      keepsCast: true,
    });
  });

  test.each([
    expression("'new'::billing.order_status"),
    expression("'new'::text"),
    expression("now()"),
    { kind: "string" as const, value: "'new'::order_status" },
    null,
  ])("DB-14.1 %j has no cast to the enum", (columnDefault) => {
    expect(defaultWithoutEnum(columnDefault, status)).toEqual({
      newDefault: columnDefault,
      keepsCast: false,
    });
  });
});
