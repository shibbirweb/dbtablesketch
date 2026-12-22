// A diagram whose names, comments and SQL hold what Markdown reads as its own (EX-10.2), with every
// kind of object Markdown for AI writes in a form of its own: two schemas, composite keys, index
// parts, checks on columns and tables, an enum without values and names above U+FFFF, which
// JavaScript and Rust sort differently unless both compare UTF-16 code units.
import type { Column, Diagram, Index, Relationship, Table } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

function columnOf(id: string, name: string, settings: Partial<Column> = {}): Column {
  return {
    id,
    name,
    type: { name: "int", params: [], array_dims: 0 },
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

function tableOf(id: string, name: string, settings: Partial<Table> = {}): Table {
  return {
    id,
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

function indexOf(id: string, settings: Partial<Index>): Index {
  return { id, name: null, kind: "index", method: null, parts: [], comment: "", ...settings };
}

function relationshipOf(
  id: string,
  from: Relationship["from"],
  to: Relationship["to"],
  settings: Partial<Relationship> = {},
): Relationship {
  return {
    id,
    name: null,
    kind: "many_to_one",
    from,
    to,
    from_optional: false,
    to_optional: false,
    on_delete: null,
    on_update: null,
    color: null,
    comment: "",
    ...settings,
  };
}

const hardColumns: Column[] = [
  columnOf("hard-pipe", "a|b", { comment: "one | two \\| three \\" }),
  columnOf("hard-emphasis", "*star* _edge_ mid_word", { comment: "**bold** ~~gone~~ __init__" }),
  columnOf("hard-backtick", "`tick`", { comment: "``two`` & `one`" }),
  columnOf("hard-html", "<b>bold</b>", { comment: "&amp; &#35; R&D <!-- note -->" }),
  columnOf("hard-link", "[x](y)", { comment: "![image](z) # 1. - +" }),
  columnOf("hard-lines", "two\nlines", { comment: "\nfirst\r\nsecond\rthird\n\nlast\n" }),
  columnOf("hard-unsigned", "amount", {
    type: { name: "decimal", params: [10, 2], array_dims: 0 },
    unsigned: true,
    default: { kind: "number", value: 1.5 },
  }),
  columnOf("hard-values", "choice", {
    type: { name: "enum", params: [], array_dims: 0, values: ["a|b", "it's", "`"] },
    nullable: true,
    default: { kind: "string", value: "it's a|b" },
  }),
  columnOf("hard-regular", "pattern", {
    default: { kind: "string", value: "^(a\\|b)`*$" },
    checks: [{ id: "check-pattern", name: null, expression: "pattern <> '`' || '``'" }],
  }),
  columnOf("hard-expression", "ticks", {
    default: { kind: "expression", value: "`a`\n+ 1" },
    unique: true,
  }),
];

/** The hard diagram; every id is fixed, so its file is the same on every run. */
export function markdownHardDiagram(): Diagram {
  const document = blogDiagram();
  const tables: Table[] = [
    tableOf("t-hard", "# hard_ #", {
      comment: "    1. not a list\n- nor this\n===\n| a | b |\n| - | - |\n:-|-:\n\n> quote\n#",
      columns: hardColumns,
      checks: [{ id: "check-table", name: "- amount_", expression: "amount > 0" }],
      group_id: "g-hard",
    }),
    tableOf("t-wide", "\u{1f600}", { group_id: "g-hard" }),
    tableOf("t-ligature", "\ufb00"),
    tableOf("t-lines", "lines", {
      schema_id: "s-sales",
      columns: [
        columnOf("lines-order", "order_id", { primary_key: true }),
        columnOf("lines-shop", "shop_id", { primary_key: true }),
        columnOf("lines-parent", "parent", { nullable: true }),
      ],
      group_id: "g-sales",
    }),
    tableOf("t-orders", "orders", {
      schema_id: "s-sales",
      columns: [
        columnOf("orders-id", "id", { auto_increment: true }),
        columnOf("orders-shop", "shop_id"),
        columnOf("orders-email", "email", {
          type: { name: "varchar", params: [255], array_dims: 0 },
        }),
      ],
      indexes: [
        indexOf("i-key", {
          name: "orders_pkey",
          kind: "primary",
          parts: [
            { column_id: "orders-id", order: "asc" },
            { column_id: "orders-shop", order: "asc" },
          ],
        }),
        indexOf("i-email", {
          kind: "unique",
          method: "btree",
          parts: [
            { column_id: "orders-email", order: "desc", length: 10 },
            { expression: "(lower(`email`))", order: "asc" },
          ],
          comment: "Finds an address\nfast",
        }),
      ],
      group_id: "g-sales",
    }),
    tableOf("t-lines-archive", "lines", { schema_id: "s-archive" }),
  ];
  const ordersEnd = { table_id: "t-orders", column_ids: ["orders-id", "orders-shop"] };
  return {
    ...document,
    id: "d-markdown-hard-text",
    name: "Hard * text #",
    description: "",
    dialect: "mysql",
    schema: {
      schemas: [
        { id: "s-sales", name: "sales", comment: "" },
        { id: "s-archive", name: "archive", comment: "" },
      ],
      enums: [
        { id: "e-empty", schema_id: null, name: "undecided", values: [], comment: "Later" },
        {
          id: "e-state",
          schema_id: "s-sales",
          name: "state",
          values: [
            { name: "new", comment: "" },
            { name: "*paid*", comment: "Money\nin" },
          ],
          comment: "",
        },
      ],
      tables,
      relationships: [
        relationshipOf(
          "r-lines-parent",
          { table_id: "t-lines", column_ids: ["lines-parent"] },
          { table_id: "t-lines", column_ids: ["lines-order"] },
          { kind: "one_to_one", on_delete: "set_null", on_update: "no_action" },
        ),
        relationshipOf(
          "r-lines-orders",
          { table_id: "t-lines", column_ids: ["lines-order", "lines-shop"] },
          ordersEnd,
          { name: "fk_lines_orders", on_delete: "cascade", comment: "Both\ncolumns" },
        ),
        relationshipOf(
          "r-hard-orders",
          { table_id: "t-hard", column_ids: ["hard-pipe"] },
          { table_id: "t-orders", column_ids: ["orders-email"] },
          { kind: "many_to_many" },
        ),
        relationshipOf(
          "r-hard-lines",
          { table_id: "t-hard", column_ids: ["hard-expression"] },
          { table_id: "t-hard", column_ids: ["hard-pipe"] },
        ),
      ],
      groups: [
        { id: "g-sales", name: "Sales", color: null, comment: "What was sold" },
        { id: "g-hard", name: "- Hard", color: null, comment: "" },
        { id: "g-empty", name: "Empty", color: null, comment: "" },
      ],
      notes: [
        {
          id: "n-list",
          name: null,
          content: "Steps:\n\n1. one\n+ two\n~~~\n<div>",
          color: "yellow",
          font_size: "m",
          group_id: null,
        },
        {
          id: "n-blank",
          name: "Blank",
          content: " \n",
          color: "blue",
          font_size: "m",
          group_id: null,
        },
      ],
    },
    layout: {
      tables: Object.fromEntries(
        tables.map((table, position) => [
          table.id,
          { x: position * 400, y: 0, width: 260, collapsed: false, locked: false },
        ]),
      ),
      groups: Object.fromEntries(
        ["g-sales", "g-hard", "g-empty"].map((groupId, position) => [
          groupId,
          { x: position * 900, y: 600, width: 400, height: 300, collapsed: false },
        ]),
      ),
      notes: Object.fromEntries(
        ["n-list", "n-blank"].map((noteId, position) => [
          noteId,
          { x: position * 300, y: 1000, width: 220, height: 140 },
        ]),
      ),
      relationships: {},
    },
  };
}
