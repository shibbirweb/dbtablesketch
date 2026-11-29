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

/** The 8 note colors (SN-02); yellow is the default. */
export const noteColorNames = [
  "yellow",
  "orange",
  "pink",
  "purple",
  "blue",
  "teal",
  "green",
  "gray",
] as const;
export type NoteColorName = (typeof noteColorNames)[number];

/** Note text sizes (SN-03): 16, 18, 20 and 22 px at 100% zoom. */
export const noteFontSizes = { small: 16, medium: 18, large: 20, extraLarge: 22 } as const;
export type NoteFontSize = keyof typeof noteFontSizes;

export type SampleNote = {
  id: string;
  text: string;
  color: NoteColorName;
  fontSize: NoteFontSize;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** One-to-many is stored as many-to-one with the ends swapped (06-data-model.md). */
export type RelationshipKind = "many_to_one" | "one_to_one";
export const referentialActions = [
  "cascade",
  "restrict",
  "set_null",
  "set_default",
  "no_action",
] as const;
export type ReferentialAction = (typeof referentialActions)[number];

export type SampleRelationship = {
  id: string;
  kind: RelationshipKind;
  /** Child rows may have no parent (a nullable foreign key). */
  fromOptional: boolean;
  /** Parent rows may have no children. */
  toOptional: boolean;
  onDelete: ReferentialAction | null;
  onUpdate: ReferentialAction | null;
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

type ColumnShorthand = [
  name: string,
  type: string,
  keyType?: ColumnKeyType,
  isNullable?: boolean,
  comment?: string,
];

function columns(tableId: string, shorthands: ColumnShorthand[]): SampleColumn[] {
  return shorthands.map(([name, type, keyType = "none", isNullable = false, comment]) => ({
    id: `${tableId}.${name}`,
    name,
    type,
    keyType,
    isNullable,
    ...(comment ? { comment } : {}),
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
        ["email", "varchar(255)", "unique", false, "Used to sign in; stored lowercase"],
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
        ["status", "varchar(32)", "none", false, "pending, paid, shipped or cancelled"],
        ["total_cents", "integer", "none", false, "Sum of the order items, in cents"],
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
        ["stock", "integer", "none", false, "Units on hand; never below zero"],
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

function relationship(
  from: string,
  to: string,
  details: Partial<
    Pick<SampleRelationship, "kind" | "fromOptional" | "toOptional" | "onDelete">
  > = {},
): SampleRelationship {
  const [fromTableId = "", fromColumnName = ""] = from.split(".");
  const [toTableId = "", toColumnName = ""] = to.split(".");
  return {
    id: `${from}->${to}`,
    kind: details.kind ?? "many_to_one",
    fromOptional: details.fromOptional ?? false,
    toOptional: details.toOptional ?? true,
    onDelete: details.onDelete ?? null,
    onUpdate: null,
    fromTableId,
    fromColumnId: `${fromTableId}.${fromColumnName}`,
    toTableId,
    toColumnId: `${toTableId}.${toColumnName}`,
  };
}

export function sampleRelationships(): SampleRelationship[] {
  return [
    relationship("orders.user_id", "users.id", { onDelete: "restrict" }),
    relationship("order_items.order_id", "orders.id", { onDelete: "cascade" }),
    relationship("order_items.product_id", "products.id", { onDelete: "restrict" }),
    relationship("products.category_id", "categories.id", {
      fromOptional: true,
      onDelete: "set_null",
    }),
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
      color: "yellow",
      fontSize: "small",
      x: 990,
      y: 400,
      width: 260,
      height: 150,
    },
  ];
}
