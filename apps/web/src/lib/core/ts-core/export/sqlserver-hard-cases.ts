// A diagram with every kind of object SQL Server's SQL writes in its own form (DB-15.7): schemas,
// identities with a seed and a second counting column, keys over columns that may be null, a key a
// foreign key names, enums, a set, an array, every kind of default, indexes the server cannot have,
// comments on everything that takes one, actions it does not know or refuses, and rows that bring
// their identity and point to a later table. For tests.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

import { checkOf, columnOf, indexOf, relationshipOf, tableOf, typeOf } from "./sqlite-hard-cases";

const loans = tableOf("loans", {
  schema_id: "s-lending",
  comment: "Books on loan\nand when they're due",
  columns: [
    columnOf("loans.id", typeOf("bigint"), {
      primary_key: true,
      nullable: true,
      auto_increment: true,
      identity: { seed: 1000, increment: 10 },
      comment: "Counts up",
      checks: [checkOf("k-id", null, "[id] > 0")],
    }),
    columnOf("loans.ticket", typeOf("int"), {
      auto_increment: true,
      default: { kind: "number", value: 7 },
    }),
    columnOf("loans.member_id", typeOf("int"), { nullable: true }),
    columnOf("loans.previous_loan_id", typeOf("bigint"), { nullable: true }),
    columnOf("loans.shelf_room", typeOf("nvarchar", [40])),
    columnOf("loans.shelf_number", typeOf("int")),
    columnOf("loans.code", typeOf("varchar", [40]), { unique: true }),
    columnOf("loans.receipt", typeOf("nvarchar", [40]), { nullable: true, unique: true }),
    columnOf(
      "loans.status",
      { enum_id: "e-status", array_dims: 0 },
      {
        default: { kind: "string", value: "it's late" },
        checks: [checkOf("k-status", "status_filled", "[status] <> N''")],
        comment: "Where the loan is\nin its life",
      },
    ),
    columnOf("loans.past", { enum_id: "e-status", array_dims: 1 }, { nullable: true }),
    columnOf("loans.genres", typeOf("set", [], ["novel", "poetry"]), { nullable: true }),
    columnOf("loans.fee", typeOf("decimal", [8, 2]), {
      unsigned: true,
      default: { kind: "number", value: 0.5 },
      checks: [
        checkOf("k-fee-low", null, "[fee] >= 0"),
        checkOf("k-fee-high", null, "[fee] < 100"),
      ],
    }),
    columnOf("loans.is_open", typeOf("bit"), { default: { kind: "boolean", value: true } }),
    columnOf("loans.returned_at", typeOf("datetime2", [0]), {
      nullable: true,
      default: { kind: "null" },
    }),
    columnOf("loans.lent_at", typeOf("datetime2"), {
      default: { kind: "expression", value: "sysdatetime()" },
    }),
    columnOf("loans.token", typeOf("uniqueidentifier"), {
      default: { kind: "expression", value: "newid()" },
    }),
    columnOf("loans.note", typeOf("nvarchar", ["max"]), { nullable: true }),
  ],
  indexes: [
    indexOf("i-shelf", {
      name: "one_per_shelf",
      kind: "unique",
      parts: [
        { column_id: "loans.shelf_room", order: "asc" },
        { column_id: "loans.shelf_number", order: "desc" },
      ],
      comment: "One loan per place",
    }),
    indexOf("i-member-day", {
      name: "one_per_day",
      kind: "unique",
      parts: [
        { column_id: "loans.member_id", order: "asc" },
        { column_id: "loans.lent_at", order: "desc" },
        { column_id: "loans.returned_at", order: "asc" },
      ],
      comment: "One a day",
    }),
    indexOf("i-by-date", {
      name: "by ] date",
      parts: [
        { column_id: "loans.lent_at", order: "desc" },
        { column_id: "loans.code", order: "asc", length: 10 },
      ],
      comment: "Newest first",
    }),
    indexOf("i-code", {
      kind: "unique",
      parts: [{ expression: "lower([code])", order: "asc" }],
    }),
    indexOf("i-note", {
      name: "words",
      method: "fulltext",
      parts: [{ column_id: "loans.note", order: "asc" }],
    }),
  ],
  checks: [
    checkOf("k-loans", "fee_when_open", "[is_open] = 1 OR [fee] > 0"),
    checkOf("k-self", null, "[previous_loan_id] <> [id]"),
  ],
  records: {
    columns: [
      "loans.id",
      "loans.member_id",
      "loans.previous_loan_id",
      "loans.shelf_room",
      "loans.shelf_number",
      "loans.code",
      "loans.is_open",
      "loans.lent_at",
    ],
    rows: [
      [1000, 1, 1010, "north", 4, "a-1", true, { expression: "sysdatetime()" }],
      [1010, null, null, "north", 5, "it's 2", false, "2026-12-23 10:00:00"],
    ],
  },
});

const members = tableOf("members", {
  columns: [
    columnOf("members.id", typeOf("int"), { primary_key: true }),
    columnOf("members.order", typeOf("nvarchar", [60])),
    columnOf("members.badge", typeOf("int"), { nullable: true, unique: true }),
    columnOf("members.tier", typeOf("enum", [], ["basic", "it's gold"]), {
      default: { kind: "string", value: "basic" },
    }),
    columnOf("members.room", typeOf("nvarchar", [40])),
    columnOf("members.home", typeOf("geography"), { nullable: true }),
    columnOf("members.plan", typeOf("geometry"), { nullable: true }),
  ],
  indexes: [
    indexOf("i-pair", {
      kind: "unique",
      parts: [
        { column_id: "members.order", order: "asc" },
        { column_id: "members.tier", order: "asc" },
      ],
      comment: "Named for its comment",
    }),
    indexOf("i-home", {
      name: "by_home",
      method: "spatial",
      parts: [{ column_id: "members.home", order: "asc" }],
    }),
    indexOf("i-plan", {
      name: "by_plan",
      method: "spatial",
      parts: [{ column_id: "members.plan", order: "asc" }],
    }),
  ],
  records: {
    columns: ["members.id", "members.order", "members.badge", "members.room"],
    rows: [[1, "first", 12, "north"]],
  },
});

const shelves = tableOf("shelves", {
  schema_id: "s-lending",
  columns: [
    columnOf("shelves.room", typeOf("nvarchar", [40]), { nullable: true }),
    columnOf("shelves.number", typeOf("int")),
    columnOf("shelves.serial", typeOf("numeric", [12]), { auto_increment: true }),
  ],
  indexes: [
    indexOf("i-shelves-key", {
      name: "shelves_key",
      kind: "primary",
      parts: [
        { column_id: "shelves.room", order: "asc" },
        { column_id: "shelves.number", order: "desc" },
      ],
    }),
  ],
  records: {
    columns: ["shelves.room", "shelves.number"],
    rows: [
      ["north", 4],
      ["north", 5],
    ],
  },
});

const rooms = tableOf("rooms", {
  comment: "Where the shelves are",
  columns: [
    columnOf("rooms.code", typeOf("nvarchar", [40]), { primary_key: true }),
    columnOf("rooms.badge", typeOf("int"), { nullable: true }),
  ],
  records: { columns: ["rooms.code"], rows: [["north"]] },
});

/** Every kind of object in a SQL Server diagram, with rows whose foreign keys all hold. */
export function sqlserverHardCases(): Diagram {
  const diagram = blogDiagram();
  const tables = structuredClone([loans, members, shelves, rooms]);
  return {
    ...diagram,
    name: "Hard cases",
    dialect: "sqlserver",
    schema: {
      ...diagram.schema,
      schemas: [
        { id: "s-lending", name: "lending", comment: "What's on loan" },
        { id: "s-odd", name: "odd ] name", comment: "" },
      ],
      enums: [
        {
          id: "e-status",
          schema_id: null,
          name: "loan_status",
          values: [
            { name: "out", comment: "" },
            { name: "it's late", comment: "" },
          ],
          comment: "",
        },
      ],
      tables,
      relationships: [
        relationshipOf("r-member", ["loans.member_id"], ["members.id"], {
          name: "loan_member",
          on_delete: "set_null",
        }),
        relationshipOf("r-previous", ["loans.previous_loan_id"], ["loans.id"], {
          on_delete: "restrict",
          on_update: "no_action",
        }),
        relationshipOf(
          "r-shelf",
          ["loans.shelf_room", "loans.shelf_number"],
          ["shelves.room", "shelves.number"],
          { on_delete: "restrict", on_update: "cascade" },
        ),
        relationshipOf("r-room", ["shelves.room"], ["rooms.code"]),
        relationshipOf("r-member-room", ["members.room"], ["rooms.code"], {
          name: "member_room",
          on_delete: "set_null",
          on_update: "no_action",
        }),
        relationshipOf("r-badge", ["rooms.badge"], ["members.badge"]),
        relationshipOf("r-visits", ["members.id"], ["rooms.code"], { kind: "many_to_many" }),
      ],
    },
    layout: {
      ...diagram.layout,
      tables: Object.fromEntries(
        tables.map((table, position) => [
          table.id,
          { x: position * 360, y: 0, width: 240, collapsed: false, locked: false },
        ]),
      ),
    },
  };
}
