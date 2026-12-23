// A diagram with every kind of object SQLite's SQL writes in its own form (DB-10.5): keys that
// count and keys that do not, foreign keys to a later table, to the table itself and of two
// columns, unique keys, index names used twice, checks, enums, a set, an array, every kind of
// default, type names SQLite cannot read bare, comments of two lines and rows that point to a later
// table.
import type {
  Check,
  Column,
  ColumnType,
  Diagram,
  Index,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

export function typeOf(
  name: string,
  params: (number | string)[] = [],
  values?: string[],
): ColumnType {
  return { name, params, array_dims: 0, ...(values ? { values } : {}) };
}

export function columnOf(id: string, type: ColumnType, settings: Partial<Column> = {}): Column {
  return {
    id,
    name: id.slice(id.indexOf(".") + 1),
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
    ...settings,
  };
}

export function checkOf(id: string, name: string | null, expression: string): Check {
  return { id, name, expression };
}

export function indexOf(id: string, settings: Partial<Index>): Index {
  return { id, name: null, kind: "index", method: null, parts: [], comment: "", ...settings };
}

export function tableOf(name: string, settings: Partial<Table>): Table {
  return {
    id: name,
    schema_id: null,
    name,
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns: [],
    indexes: [],
    checks: [],
    records: null,
    ...settings,
  };
}

export function relationshipOf(
  id: string,
  from: string[],
  to: string[],
  settings: Partial<Relationship> = {},
): Relationship {
  const endOf = (columnIds: string[]) => ({
    table_id: columnIds[0]!.slice(0, columnIds[0]!.indexOf(".")),
    column_ids: columnIds,
  });
  return {
    id,
    name: null,
    kind: "many_to_one",
    from: endOf(from),
    to: endOf(to),
    from_optional: true,
    to_optional: true,
    on_delete: null,
    on_update: null,
    color: null,
    comment: "",
    ...settings,
  };
}

const loans = tableOf("loans", {
  comment: "Books on loan\nand when they are due",
  columns: [
    columnOf("loans.id", typeOf("integer"), {
      primary_key: true,
      auto_increment: true,
      comment: "Counts up",
      checks: [checkOf("k-id", null, "id > 0")],
    }),
    columnOf("loans.member_id", typeOf("integer"), { nullable: true }),
    columnOf("loans.previous_loan_id", typeOf("integer"), { nullable: true }),
    columnOf("loans.shelf_room", typeOf("text")),
    columnOf("loans.shelf_number", typeOf("int")),
    columnOf("loans.code", typeOf("varchar", [40]), { unique: true }),
    columnOf(
      "loans.status",
      { enum_id: "e-status", array_dims: 0 },
      {
        default: { kind: "string", value: "it's late" },
        checks: [checkOf("k-status", "status_filled", "status <> ''")],
        comment: "Where the loan is\nin its life",
      },
    ),
    columnOf("loans.past", { enum_id: "e-status", array_dims: 1 }, { nullable: true }),
    columnOf("loans.genres", typeOf("set", [], ["novel", "poetry"]), { nullable: true }),
    columnOf("loans.fee", typeOf("decimal", [8, 2]), {
      default: { kind: "number", value: 0.5 },
      checks: [checkOf("k-fee-low", null, "fee >= 0"), checkOf("k-fee-high", null, "fee < 100")],
    }),
    columnOf("loans.is_open", typeOf("boolean"), { default: { kind: "boolean", value: true } }),
    columnOf("loans.returned_at", typeOf("datetime"), {
      nullable: true,
      default: { kind: "null" },
    }),
    columnOf("loans.lent_at", typeOf("datetime"), {
      default: { kind: "expression", value: "current_timestamp" },
    }),
    columnOf("loans.token", typeOf("text"), {
      default: { kind: "expression", value: "lower(hex(randomblob(16)))" },
    }),
  ],
  indexes: [
    indexOf("i-by-date", {
      name: "by_date",
      parts: [
        { column_id: "loans.lent_at", order: "desc" },
        { column_id: "loans.code", order: "asc", length: 10 },
      ],
      comment: "Newest first\nthen by code",
    }),
    indexOf("i-shelf", {
      name: "one_per_shelf",
      kind: "unique",
      parts: [
        { column_id: "loans.shelf_room", order: "asc" },
        { column_id: "loans.shelf_number", order: "desc" },
      ],
      comment: "One loan per place",
    }),
    indexOf("i-code", {
      kind: "unique",
      parts: [{ expression: "lower(code)", order: "asc" }],
    }),
    indexOf("i-members", {
      name: "Members",
      parts: [{ column_id: "loans.member_id", order: "asc" }],
    }),
  ],
  checks: [
    checkOf("k-loans", "fee_when_open", "is_open OR fee > 0"),
    checkOf("k-self", null, "previous_loan_id <> id"),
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
      [1, 1, 2, "north", 4, "a-1", true, { expression: "datetime('now')" }],
      [2, null, null, "north", 5, "it's 2", false, "2026-12-23 10:00:00"],
    ],
  },
});

const members = tableOf("members", {
  columns: [
    columnOf("members.id", typeOf("integer"), { primary_key: true }),
    columnOf("members.order", typeOf("text")),
    columnOf("members.tier", typeOf("enum", [], ["basic", "it's gold"]), {
      default: { kind: "string", value: "basic" },
    }),
    columnOf("members.shape", typeOf("my-type", [3, 4]), { nullable: true }),
    columnOf("members.choice", typeOf("set"), { nullable: true }),
    columnOf("members.side", typeOf("left"), { nullable: true }),
    columnOf("members.embedding", typeOf("vector", [3, "float32"]), { nullable: true }),
    columnOf("members.visits", typeOf("unsigned big int"), { nullable: true, unsigned: true }),
  ],
  indexes: [
    indexOf("i-by-date-again", {
      name: "BY_DATE",
      parts: [{ column_id: "members.order", order: "asc" }],
    }),
    indexOf("i-pair", {
      kind: "unique",
      parts: [
        { column_id: "members.order", order: "asc" },
        { column_id: "members.tier", order: "asc" },
      ],
    }),
  ],
  records: { columns: ["members.id", "members.order"], rows: [[1, "first"]] },
});

const shelves = tableOf("shelves", {
  columns: [
    columnOf("shelves.room", typeOf("text"), { primary_key: true }),
    columnOf("shelves.number", typeOf("int"), { primary_key: true }),
  ],
  indexes: [
    indexOf("i-shelves-key", {
      name: "shelves_key",
      kind: "primary",
      parts: [
        { column_id: "shelves.room", order: "asc" },
        { column_id: "shelves.number", order: "asc" },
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
  columns: [columnOf("rooms.code", typeOf("text"), { primary_key: true })],
  records: { columns: ["rooms.code"], rows: [["north"]] },
});

/** Every kind of object in a SQLite diagram, with rows whose foreign keys all hold. */
export function sqliteHardCases(): Diagram {
  const diagram = blogDiagram();
  const tables = structuredClone([loans, members, shelves, rooms]);
  return {
    ...diagram,
    name: "Hard cases",
    dialect: "sqlite",
    schema: {
      ...diagram.schema,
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
          on_delete: "set_default",
          on_update: "no_action",
        }),
        relationshipOf(
          "r-shelf",
          ["loans.shelf_room", "loans.shelf_number"],
          ["shelves.room", "shelves.number"],
          { on_delete: "restrict", on_update: "cascade" },
        ),
        relationshipOf("r-room", ["shelves.room"], ["rooms.code"]),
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
