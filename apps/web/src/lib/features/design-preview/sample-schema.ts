// A fixed sample schema for the editor's design preview: an online shop. The real editor reads
// diagrams through the core (D14); until the canvas work in Phase 1 lands, the layout is designed
// against this data. Positions are canvas coordinates at 100% zoom.
export const tableColorNames = ["blue", "teal", "amber", "rose", "violet", "green"] as const;
export type TableColorName = (typeof tableColorNames)[number];

export type SampleColumn = {
  name: string;
  type: string;
  key?: "primary" | "foreign";
  isNullable?: boolean;
  hasComment?: boolean;
};

export type SampleIndex = {
  name: string;
  columns: string[];
  isUnique?: boolean;
};

export type SampleTable = {
  id: string;
  name: string;
  color: TableColorName;
  comment?: string;
  x: number;
  y: number;
  width: number;
  columns: SampleColumn[];
  indexes: SampleIndex[];
};

export type SampleRelationship = {
  id: string;
  /** The many side: the table and column holding the foreign key. */
  fromTableId: string;
  fromColumn: string;
  /** The one side: the referenced table and column. */
  toTableId: string;
  toColumn: string;
};

export type SampleIssue = {
  id: string;
  severity: "warning" | "error";
  tableId: string;
  message: string;
};

export const sampleDiagram = {
  name: "Online shop",
  dialect: "PostgreSQL",
};

export const sampleTables: SampleTable[] = [
  {
    id: "users",
    name: "users",
    color: "blue",
    comment: "People who can sign in and order",
    x: 60,
    y: 80,
    width: 230,
    columns: [
      { name: "id", type: "uuid", key: "primary" },
      { name: "email", type: "varchar(255)" },
      { name: "name", type: "varchar(120)" },
      { name: "phone", type: "varchar(32)", isNullable: true },
      { name: "created_at", type: "timestamptz" },
    ],
    indexes: [{ name: "users_email_unique", columns: ["email"], isUnique: true }],
  },
  {
    id: "orders",
    name: "orders",
    color: "teal",
    x: 400,
    y: 60,
    width: 240,
    columns: [
      { name: "id", type: "uuid", key: "primary" },
      { name: "user_id", type: "uuid", key: "foreign" },
      { name: "status", type: "order_status" },
      { name: "total_cents", type: "integer" },
      { name: "note", type: "text", isNullable: true, hasComment: true },
      { name: "placed_at", type: "timestamptz" },
    ],
    indexes: [{ name: "orders_user_id_index", columns: ["user_id"] }],
  },
  {
    id: "order_items",
    name: "order_items",
    color: "teal",
    x: 740,
    y: 120,
    width: 240,
    columns: [
      { name: "id", type: "uuid", key: "primary" },
      { name: "order_id", type: "uuid", key: "foreign" },
      { name: "product_id", type: "uuid", key: "foreign" },
      { name: "quantity", type: "integer" },
      { name: "price_cents", type: "integer" },
    ],
    indexes: [],
  },
  {
    id: "products",
    name: "products",
    color: "amber",
    x: 420,
    y: 360,
    width: 240,
    columns: [
      { name: "id", type: "uuid", key: "primary" },
      { name: "category_id", type: "uuid", key: "foreign" },
      { name: "name", type: "varchar(200)" },
      { name: "price_cents", type: "integer" },
      { name: "stock", type: "integer" },
    ],
    indexes: [{ name: "products_category_id_index", columns: ["category_id"] }],
  },
  {
    id: "categories",
    name: "categories",
    color: "violet",
    x: 80,
    y: 400,
    width: 220,
    columns: [
      { name: "id", type: "uuid", key: "primary" },
      { name: "name", type: "varchar(120)" },
      { name: "slug", type: "varchar(120)" },
    ],
    indexes: [{ name: "categories_slug_unique", columns: ["slug"], isUnique: true }],
  },
  {
    id: "reviews",
    name: "reviews",
    color: "rose",
    x: 760,
    y: 420,
    width: 230,
    columns: [
      { name: "product_id", type: "uuid", key: "foreign" },
      { name: "user_id", type: "uuid", key: "foreign" },
      { name: "rating", type: "smallint" },
      { name: "body", type: "text", isNullable: true },
    ],
    indexes: [],
  },
];

export const sampleRelationships: SampleRelationship[] = [
  {
    id: "orders-users",
    fromTableId: "orders",
    fromColumn: "user_id",
    toTableId: "users",
    toColumn: "id",
  },
  {
    id: "order-items-orders",
    fromTableId: "order_items",
    fromColumn: "order_id",
    toTableId: "orders",
    toColumn: "id",
  },
  {
    id: "order-items-products",
    fromTableId: "order_items",
    fromColumn: "product_id",
    toTableId: "products",
    toColumn: "id",
  },
  {
    id: "products-categories",
    fromTableId: "products",
    fromColumn: "category_id",
    toTableId: "categories",
    toColumn: "id",
  },
  {
    id: "reviews-products",
    fromTableId: "reviews",
    fromColumn: "product_id",
    toTableId: "products",
    toColumn: "id",
  },
];

export const sampleIssues: SampleIssue[] = [
  {
    id: "reviews-no-primary-key",
    severity: "warning",
    tableId: "reviews",
    message: "reviews has no primary key",
  },
  {
    id: "reviews-user-id-unlinked",
    severity: "warning",
    tableId: "reviews",
    message: "reviews.user_id looks like a foreign key but has no relationship",
  },
  {
    id: "order-items-no-index",
    severity: "warning",
    tableId: "order_items",
    message: "order_items.order_id has no index",
  },
];
