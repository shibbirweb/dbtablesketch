// The sample schema for the editor's design preview: an online shop. The real editor reads
// diagrams through the core (D14); until then the layout and its editing are designed against
// this data. Positions are canvas coordinates at 100% zoom. Columns have ids, so renaming one
// keeps its relationships and indexes.
export const tableColorNames = ["blue", "teal", "amber", "rose", "violet", "green"] as const;
export type TableColorName = (typeof tableColorNames)[number];

/** A column's key type (CO-02): foreign keys are not a key type, they come from relationships. */
export type ColumnKeyType = "primary" | "unique" | "index" | "none";

export type SampleColumn = {
  id: string;
  name: string;
  type: string;
  keyType: ColumnKeyType;
  isNullable: boolean;
  comment?: string;
};

export type SampleIndex = {
  id: string;
  columnIds: string[];
  isUnique: boolean;
};

export type SampleTable = {
  id: string;
  name: string;
  color: TableColorName;
  /** The group the table belongs to (GR-01); its region on the canvas wraps its tables. */
  groupId?: string;
  comment?: string;
  x: number;
  y: number;
  width: number;
  columns: SampleColumn[];
  indexes: SampleIndex[];
};

export type SampleGroup = {
  id: string;
  name: string;
  color: TableColorName;
};

export type SampleNote = {
  id: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type SampleRelationship = {
  id: string;
  /** The many side: the table and column holding the foreign key. */
  fromTableId: string;
  fromColumnId: string;
  /** The one side: the referenced table and column. */
  toTableId: string;
  toColumnId: string;
  /** The point the line is routed through, from the automatic route's middle (RL-09.2). */
  bend?: { x: number; y: number };
};

export const sampleDiagram = {
  name: "Online shop",
  dialect: "PostgreSQL",
};

/** Common PostgreSQL types offered while typing a column type (CO-03 brings the real picker). */
export const sampleColumnTypes = [
  "bigint",
  "boolean",
  "date",
  "decimal(10,2)",
  "integer",
  "jsonb",
  "smallint",
  "text",
  "timestamptz",
  "uuid",
  "varchar(255)",
];

type ColumnShorthand = [name: string, type: string, keyType?: ColumnKeyType, isNullable?: boolean];

function columns(tableId: string, shorthands: ColumnShorthand[]): SampleColumn[] {
  return shorthands.map(([name, type, keyType = "none", isNullable = false]) => ({
    id: `${tableId}.${name}`,
    name,
    type,
    keyType,
    isNullable,
  }));
}

export function sampleTables(): SampleTable[] {
  return [
    {
      id: "users",
      name: "users",
      color: "blue",
      groupId: "accounts",
      comment: "People who can sign in and order",
      x: 40,
      y: 70,
      width: 240,
      columns: columns("users", [
        ["id", "uuid", "primary"],
        ["email", "varchar(255)", "unique"],
        ["name", "varchar(120)"],
        ["phone", "varchar(32)", "none", true],
        ["created_at", "timestamptz"],
      ]),
      indexes: [],
    },
    {
      id: "orders",
      name: "orders",
      color: "teal",
      groupId: "sales",
      x: 360,
      y: 70,
      width: 250,
      columns: columns("orders", [
        ["id", "uuid", "primary"],
        ["user_id", "uuid", "index"],
        ["status", "varchar(32)"],
        ["total_cents", "integer"],
        ["note", "text", "none", true],
        ["placed_at", "timestamptz"],
      ]),
      indexes: [],
    },
    {
      id: "order_items",
      name: "order_items",
      color: "teal",
      groupId: "sales",
      x: 670,
      y: 70,
      width: 250,
      columns: columns("order_items", [
        ["id", "uuid", "primary"],
        ["order_id", "uuid"],
        ["product_id", "uuid"],
        ["quantity", "integer"],
        ["price_cents", "integer"],
      ]),
      indexes: [],
    },
    {
      id: "products",
      name: "products",
      color: "amber",
      groupId: "catalog",
      x: 360,
      y: 400,
      width: 250,
      columns: columns("products", [
        ["id", "uuid", "primary"],
        ["category_id", "uuid", "index"],
        ["name", "varchar(200)"],
        ["price_cents", "integer"],
        ["stock", "integer"],
      ]),
      indexes: [],
    },
    {
      id: "categories",
      name: "categories",
      color: "violet",
      groupId: "catalog",
      x: 40,
      y: 400,
      width: 230,
      columns: columns("categories", [
        ["id", "uuid", "primary"],
        ["name", "varchar(120)"],
        ["slug", "varchar(120)", "unique"],
      ]),
      indexes: [],
    },
    {
      id: "reviews",
      name: "reviews",
      color: "rose",
      groupId: "catalog",
      x: 670,
      y: 400,
      width: 240,
      columns: columns("reviews", [
        ["product_id", "uuid"],
        ["user_id", "uuid"],
        ["rating", "smallint"],
        ["body", "text", "none", true],
      ]),
      indexes: [
        {
          id: "reviews_product_id_user_id_unique",
          columnIds: ["reviews.product_id", "reviews.user_id"],
          isUnique: true,
        },
      ],
    },
  ];
}

function relationship(from: string, to: string): SampleRelationship {
  const [fromTableId = "", fromColumnName = ""] = from.split(".");
  const [toTableId = "", toColumnName = ""] = to.split(".");
  return {
    id: `${from}->${to}`,
    fromTableId,
    fromColumnId: `${fromTableId}.${fromColumnName}`,
    toTableId,
    toColumnId: `${toTableId}.${toColumnName}`,
  };
}

export function sampleRelationships(): SampleRelationship[] {
  return [
    relationship("orders.user_id", "users.id"),
    relationship("order_items.order_id", "orders.id"),
    relationship("order_items.product_id", "products.id"),
    relationship("products.category_id", "categories.id"),
    relationship("reviews.product_id", "products.id"),
  ];
}

export function sampleGroups(): SampleGroup[] {
  return [
    { id: "accounts", name: "Accounts", color: "blue" },
    { id: "sales", name: "Sales", color: "teal" },
    { id: "catalog", name: "Catalog", color: "amber" },
  ];
}

export function sampleNotes(): SampleNote[] {
  return [
    {
      id: "note-review-key",
      text: "reviews: one review per user and product, so the unique index on (product_id, user_id) can become the primary key.",
      x: 990,
      y: 400,
      width: 200,
      height: 120,
    },
  ];
}
