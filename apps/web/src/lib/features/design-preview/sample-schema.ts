// The sample schema for the editor's design preview: an online shop. The real editor reads
// diagrams through the core (D14); until then the layout and its editing are designed against
// this data. Positions are canvas coordinates at 100% zoom. Columns have ids, so renaming one
// keeps its relationships and indexes.
// The note colors and text sizes are shared with the real canvas (SN-02, SN-03).
import type { TableColorName as PaletteColorName } from "#lib/features/canvas/table-colors.ts";
import type { ManualRoute } from "#lib/features/canvas-ui/manual-route.ts";
import type { NoteColorName, NoteFontSize } from "#lib/features/canvas-ui/note-styles.ts";

export {
  noteColorNames,
  noteFontSizes,
  type NoteColorName,
  type NoteFontSize,
} from "#lib/features/canvas-ui/note-styles.ts";

export const tableColorNames = ["blue", "teal", "amber", "rose", "violet", "green"] as const;
export type TableColorName = (typeof tableColorNames)[number];

/**
 * The 12 group colors (GR-05.2): every table color token, in the palette's order, so a group can
 * match its tables. A new group takes the next one in turn.
 */
export const groupColorNames = [
  "blue",
  "sky",
  "cyan",
  "teal",
  "green",
  "lime",
  "amber",
  "orange",
  "rose",
  "pink",
  "violet",
  "slate",
] as const;
export type GroupColorName = (typeof groupColorNames)[number];

/** A column's key type (CO-02): foreign keys are not a key type, they come from relationships. */
export type ColumnKeyType = "primary" | "unique" | "index" | "none";

export type SampleColumn = {
  id: string;
  name: string;
  /** The type text; for a PostgreSQL enum column, the enum's name. */
  type: string;
  keyType: ColumnKeyType;
  isNullable: boolean;
  comment?: string;
  /** MySQL `enum` or `set` (feature 4): the values belong to the column. */
  enumValues?: string[];
  /** PostgreSQL: the named enum type (a `SampleEnum`) the column uses. */
  enumId?: string;
  /** Column attributes (feature 13): MySQL `UNSIGNED` (numbers only), auto increment
   * (`AUTO_INCREMENT`, or an identity column on PostgreSQL) and a default value as written. */
  isUnsigned?: boolean;
  isAutoIncrement?: boolean;
  /** The seed and increment of every column that counts on SQL Server (CO-07), and only there. */
  identity?: { seed: number; increment: number };
  defaultValue?: string;
  /** The column's checks (CO-20.1). */
  checks?: SampleCheck[];
};

/** A check constraint of a column or a table (CO-20), without a name when it is null. */
export type SampleCheck = { id: string; name: string | null; expression: string };

/** A PostgreSQL named enum type (`CREATE TYPE ... AS ENUM`), shared by the columns using it. */
export type SampleEnum = {
  id: string;
  name: string;
  values: string[];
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
  /** The schema it is in (DB-09); the default one when left out. */
  schemaId?: string;
  /** The group the table belongs to (GR-01); its region on the canvas wraps its tables. */
  groupId?: string;
  comment?: string;
  x: number;
  y: number;
  width: number;
  /** Collapsed on the canvas: only the header shows, lines meet it (feature 24). */
  isCollapsed?: boolean;
  /** Locked (feature 31): drags, arrow keys, arrange and Reset all positions leave it in place. */
  isLocked?: boolean;
  columns: SampleColumn[];
  indexes: SampleIndex[];
  /** The table's own checks (CO-20.2); a column's are on the column. */
  checks?: SampleCheck[];
};

/** A schema outside the default one (DB-09). */
export type SampleSchema = { id: string; name: string };

export type SampleGroup = {
  id: string;
  name: string;
  color: GroupColorName;
};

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
export type RelationshipKind = "many_to_one" | "one_to_one" | "many_to_many";
export const referentialActions = [
  "cascade",
  "restrict",
  "set_null",
  "set_default",
  "no_action",
] as const;
export type ReferentialAction = (typeof referentialActions)[number];

/** A line's color: one of the 12 table colors, or a hex value written in the code (CM-12.3). */
export type LineColor = PaletteColorName | `#${string}`;

export type SampleRelationship = {
  id: string;
  /** The foreign key's constraint name, written in the code (CM-12.2). */
  constraintName?: string;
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
  /** A route shaped by its segment and corner handles; replaces `bend` when set. */
  route?: ManualRoute;
  /**
   * The selected line's dashes flow from the foreign key to the referenced column; reversed,
   * they flow the other way. Toggled by the arrow in the relationship popup.
   */
  isFlowReversed?: boolean;
  /** The line's color (RL-13.1); unset, the line keeps the default. */
  color?: LineColor;
};

/** A right-angle route the user shaped (RL-12); both canvases share its rules. */
export type { ManualRoute };

/**
 * Everything a sample diagram holds (feature 13): the online shop (PostgreSQL, this file) and the
 * blog (MySQL, `sample-blog.ts`) open in the same preview editor, so a design change shows in
 * both.
 */
export type SampleDiagramData = {
  dialect: "postgresql" | "mysql" | "sqlserver";
  tables: SampleTable[];
  relationships: SampleRelationship[];
  groups: SampleGroup[];
  notes: SampleNote[];
  enums: SampleEnum[];
  /** Schemas outside the default one (DB-09); the samples have none. */
  schemas?: SampleSchema[];
};

export function onlineShopSample(): SampleDiagramData {
  return {
    dialect: "postgresql",
    tables: sampleTables(),
    relationships: sampleRelationships(),
    groups: sampleGroups(),
    notes: sampleNotes(),
    enums: sampleEnums(),
  };
}

type ColumnShorthand = [
  name: string,
  type: string,
  keyType?: ColumnKeyType,
  isNullable?: boolean,
  comment?: string,
  /** A PostgreSQL named enum's id (`type` is then the enum's name). */
  enumId?: string,
  /** Column attributes (feature 13). */
  attributes?: Pick<SampleColumn, "isAutoIncrement" | "defaultValue">,
];

function columns(tableId: string, shorthands: ColumnShorthand[]): SampleColumn[] {
  return shorthands.map(
    ([name, type, keyType = "none", isNullable = false, comment, enumId, attributes]) => ({
      id: `${tableId}.${name}`,
      name,
      type,
      keyType,
      isNullable,
      ...(comment ? { comment } : {}),
      ...(enumId ? { enumId } : {}),
      ...attributes,
    }),
  );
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
    // Every other case the real canvas is compared against (feature 10): a one-to-one, a line
    // with both ends optional, a many-to-many through a junction with a composite primary key,
    // two lines between the same tables, a hand-shaped line, a bent line, a reversed flow, named
    // enums (one shared, one without values), a table with many columns, a wide table, a name
    // too long for its table, a table with no columns, groups of one and of several tables, and
    // tables in no group.
    {
      id: "user_profiles",
      name: "user_profiles",
      color: "blue",
      comment: "One profile per user",
      x: -300,
      y: 70,
      width: 240,
      columns: columns("user_profiles", [
        ["user_id", "uuid", "primary"],
        ["display_name", "varchar(80)"],
        ["avatar_url", "text", "none", true],
        ["birthday", "date", "none", true],
      ]),
      indexes: [],
    },
    {
      id: "payments",
      name: "payments",
      color: "teal",
      x: 670,
      y: -260,
      width: 240,
      columns: columns("payments", [
        ["id", "uuid", "primary"],
        ["order_id", "uuid", "index"],
        ["coupon_id", "uuid", "none", true, "A coupon is optional, and may be unused"],
        ["method", "payment_method", "none", false, undefined, "payment_method"],
        ["amount_cents", "integer"],
        ["paid_at", "timestamptz", "none", true],
      ]),
      indexes: [],
    },
    {
      id: "coupons",
      name: "coupons",
      color: "violet",
      groupId: "marketing",
      x: 1000,
      y: -260,
      width: 230,
      columns: columns("coupons", [
        ["id", "uuid", "primary"],
        ["code", "varchar(32)", "unique"],
        ["kind", "coupon_kind", "none", false, "Values still to be decided", "coupon_kind"],
        ["percent_off", "smallint", "none", false, undefined, undefined, { defaultValue: "10" }],
        ["expires_at", "timestamptz", "none", true],
      ]),
      indexes: [],
    },
    {
      id: "shipment_events",
      name: "shipment_events",
      color: "green",
      groupId: "fulfillment",
      x: 40,
      y: 700,
      width: 240,
      columns: columns("shipment_events", [
        ["id", "uuid", "primary"],
        ["shipment_id", "uuid", "index"],
        ["status", "fulfillment_status", "none", false, undefined, "fulfillment_status"],
        [
          "happened_at",
          "timestamptz",
          "none",
          false,
          undefined,
          undefined,
          { defaultValue: "now()" },
        ],
      ]),
      indexes: [],
    },
    {
      id: "shipments",
      name: "shipments",
      color: "green",
      groupId: "fulfillment",
      x: 360,
      y: 700,
      width: 250,
      columns: columns("shipments", [
        ["id", "uuid", "primary"],
        ["order_id", "uuid", "index"],
        ["from_warehouse_id", "uuid", "index"],
        ["to_warehouse_id", "uuid", "index", true, "Empty until the parcel is routed"],
        [
          "status",
          "fulfillment_status",
          "none",
          false,
          undefined,
          "fulfillment_status",
          { defaultValue: "'pending'" },
        ],
        ["shipped_at", "timestamptz", "none", true],
      ]),
      indexes: [],
    },
    {
      id: "warehouses",
      name: "warehouses",
      color: "green",
      groupId: "fulfillment",
      x: 690,
      y: 700,
      width: 220,
      columns: columns("warehouses", [
        ["id", "uuid", "primary"],
        ["code", "varchar(16)", "unique"],
        ["city", "varchar(120)"],
      ]),
      indexes: [],
    },
    {
      id: "supplier_warehouses",
      name: "supplier_warehouses",
      color: "amber",
      groupId: "supply",
      comment: "Which suppliers deliver to which warehouses",
      x: 1000,
      y: 700,
      width: 250,
      columns: columns("supplier_warehouses", [
        ["warehouse_id", "uuid", "primary"],
        ["supplier_id", "uuid", "primary"],
        ["lead_time_days", "smallint"],
      ]),
      indexes: [],
    },
    {
      id: "suppliers",
      name: "suppliers",
      color: "amber",
      groupId: "supply",
      x: 1330,
      y: 700,
      width: 220,
      columns: columns("suppliers", [
        ["id", "uuid", "primary"],
        ["name", "varchar(120)"],
        ["country", "char(2)"],
      ]),
      indexes: [],
    },
    {
      id: "audit_events",
      name: "audit_events",
      color: "rose",
      comment: "Everything that changed, for support",
      x: -380,
      y: 300,
      width: 340,
      columns: columns("audit_events", [
        ["id", "bigint", "primary", false, undefined, undefined, { isAutoIncrement: true }],
        [
          "occurred_at",
          "timestamptz",
          "index",
          false,
          undefined,
          undefined,
          { defaultValue: "now()" },
        ],
        ["actor_id", "uuid", "none", true],
        ["actor_kind", "varchar(16)"],
        ["entity_table", "varchar(64)"],
        ["entity_id", "uuid"],
        ["action", "varchar(16)"],
        ["before_values", "jsonb", "none", true],
        ["after_values", "jsonb", "none", true],
        ["ip_address", "inet", "none", true],
        ["user_agent", "text", "none", true],
        ["request_id", "uuid", "unique"],
        ["note", "text", "none", true],
      ]),
      indexes: [],
    },
    {
      id: "customer_loyalty_program_memberships",
      name: "customer_loyalty_program_memberships",
      color: "violet",
      x: -300,
      y: 760,
      width: 220,
      columns: columns("customer_loyalty_program_memberships", [
        ["id", "uuid", "primary"],
        ["user_id", "uuid"],
        ["tier", "varchar(16)"],
        ["last_tier_change_notification_sent_at", "timestamptz", "none", true],
      ]),
      indexes: [],
    },
    {
      id: "archived_orders",
      name: "archived_orders",
      color: "teal",
      comment: "Columns still to come",
      x: 1330,
      y: 400,
      width: 220,
      columns: [],
      indexes: [],
    },
  ];
}

function relationship(
  from: string,
  to: string,
  details: Partial<
    Pick<
      SampleRelationship,
      | "kind"
      | "fromOptional"
      | "toOptional"
      | "onDelete"
      | "onUpdate"
      | "bend"
      | "route"
      | "isFlowReversed"
    >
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
    onUpdate: details.onUpdate ?? null,
    fromTableId,
    fromColumnId: `${fromTableId}.${fromColumnName}`,
    toTableId,
    toColumnId: `${toTableId}.${toColumnName}`,
    ...(details.bend ? { bend: details.bend } : {}),
    ...(details.route ? { route: details.route } : {}),
    ...(details.isFlowReversed ? { isFlowReversed: true } : {}),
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
    // Feature 10's cases, after the first five so their order stays.
    relationship("user_profiles.user_id", "users.id", {
      kind: "one_to_one",
      toOptional: false,
      onDelete: "cascade",
    }),
    relationship("payments.order_id", "orders.id", { onDelete: "restrict" }),
    relationship("payments.coupon_id", "coupons.id", {
      fromOptional: true,
      toOptional: true,
      onDelete: "set_null",
    }),
    // A hand-shaped line, round the products table through the gaps between the groups.
    relationship("shipments.order_id", "orders.id", {
      onDelete: "cascade",
      onUpdate: "cascade",
      route: { fromSide: "left", toSide: "right", verticalXs: [300, 640], horizontalYs: [330] },
    }),
    // Two lines between the same two tables; the second is bent so they run apart.
    relationship("shipments.from_warehouse_id", "warehouses.id", { onDelete: "restrict" }),
    relationship("shipments.to_warehouse_id", "warehouses.id", {
      fromOptional: true,
      onDelete: "set_null",
      bend: { x: 18, y: 0 },
    }),
    relationship("shipment_events.shipment_id", "shipments.id", { onDelete: "cascade" }),
    // A many-to-many through a junction, one of its lines flowing the other way.
    relationship("supplier_warehouses.warehouse_id", "warehouses.id", { onDelete: "cascade" }),
    relationship("supplier_warehouses.supplier_id", "suppliers.id", {
      onDelete: "cascade",
      isFlowReversed: true,
    }),
  ];
}

/** PostgreSQL named enums: one shared by two columns, one with no values yet. */
export function sampleEnums(): SampleEnum[] {
  return [
    {
      id: "fulfillment_status",
      name: "fulfillment_status",
      values: ["pending", "packed", "shipped", "delivered", "returned"],
    },
    { id: "payment_method", name: "payment_method", values: ["card", "bank_transfer", "wallet"] },
    { id: "coupon_kind", name: "coupon_kind", values: [] },
  ];
}

export function sampleGroups(): SampleGroup[] {
  return [
    { id: "accounts", name: "Accounts", color: "blue" },
    { id: "sales", name: "Sales", color: "teal" },
    { id: "catalog", name: "Catalog", color: "amber" },
    { id: "marketing", name: "Marketing", color: "pink" },
    { id: "fulfillment", name: "Fulfillment", color: "lime" },
    { id: "supply", name: "Supply", color: "cyan" },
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
    {
      id: "note-two-lines",
      text: "Two lines from shipments to warehouses: where a parcel leaves from and where it goes.",
      color: "blue",
      fontSize: "medium",
      x: 640,
      y: 940,
      width: 300,
      height: 120,
    },
    {
      id: "note-ungrouped",
      text: "Tables in no group sit on their own.",
      color: "green",
      fontSize: "large",
      x: -300,
      y: -120,
      width: 240,
      height: 130,
    },
  ];
}
